"""Suncrest Basin control points. Mutations run under the PvP match lock."""
from __future__ import annotations

from dataclasses import dataclass
import math
import random

from . import battleground, suncrest_nav as nav, tactics
from .battleground import BONUSES, FLAG_REACH, TEAMS, WARHORSE, Point, immune
from .casting import stop_cast
from .inputs import is_moving

BOUNDS = {"minX": -480, "maxX": 480, "minZ": -480, "maxZ": 480}
RUN_SPEED = 7.
SWIM_FACTOR = .67
CAPTURE = "suncrest_capture"
OPEN_SECONDS = 10
SECURE_SECONDS = 60
BONUS_DELAY = 180
# Total team resources per interval, indexed by uncontested base count.
RATES = ((0, 0), (10, 12), (10, 9), (10, 6), (10, 3), (30, 1))


@dataclass
class Base(Point):
    id: str
    name: str
    grave: Point
    owner: str | None = None  # The last team to secure it retains a right of defense.
    attacker: str | None = None
    deadline: float = 0

    def snapshot(self, now):
        return dict(id=self.id, name=self.name, owner=self.owner, attacker=self.attacker, grave=[self.grave.x, self.grave.z],
                    remaining=max(0, round(self.deadline - now, 2)), **self.position())

    def available(self, team):
        return (self.attacker or self.owner) != team


class Bonus(battleground.Pickup):
    def collect(self, game, player, now):
        super().collect(game, player, now)
        self.ready_at = now + BONUS_DELAY


def point(x, z):
    return Point(x, nav.surface(x, z, 0), z)


def opening(player):
    return player.casting and player.casting["abilityId"] == CAPTURE


class Battleground(battleground.Battleground):
    goal = 2000
    nav = nav

    def __init__(self):
        super().__init__()
        self.starts = {team: point(*pos) for team, pos in nav.layout()["starts"].items()}
        self.bases = {}
        for spec in nav.layout()["bases"]:
            x, z = spec["x"], spec["z"]
            base = Base(x, nav.surface(x, z, 0), z, spec["id"], spec["name"], point(*spec["grave"]))
            self.bases[base.id] = base
            x, z = spec["pickup"]
            self.pickups.append(Bonus(x, nav.surface(x, z, 0), z, random.choice(tuple(BONUSES))))
        self.counts = dict.fromkeys(TEAMS, 0)
        self.next_score = dict.fromkeys(TEAMS, math.inf)

    def snapshot(self, now, elapsed):
        now = self.finished_at if self.finished_at is not None else now
        return dict(super().snapshot(now, elapsed), bases=[base.snapshot(now) for base in self.bases.values()])

    def spawn(self, game, player, index, graveyard=False):
        if player.is_bot and not graveyard:
            nav.prepare_routes()  # First match builds the cached grid before the gates open.
        home = self.starts[player.team]
        if graveyard:
            # Resolve at the wave so a newly contested grave cannot resurrect enemies.
            graves = [b.grave for b in self.bases.values() if b.owner == player.team and not b.attacker]
            home = min(graves, key=lambda g: game._distance(player, g), default=home)
        battleground.spawn_at(game, player, index, home)

    def toggle_mount(self, game, player, now):
        if player.y < nav.DEEP_WATER and not player.mounted:
            return game._reject_cast_locked(player, WARHORSE, "water")
        super().toggle_mount(game, player, now)

    @staticmethod
    def _eligible(game, player, base, now):
        return (game.match_state == "running" and now >= game.gates_open_at and base.available(player.team)
                and not (player.dead or player.spectator or player.surrendered or player.charge
                         or player.disconnected_at is not None or player.shapeshift_form or immune(player, now))
                and now >= max(player.stun_until, player.fear_until, player.stealth_until, player.jump_until)
                and not is_moving(player.input) and game._distance(player, base) <= FLAG_REACH
                and game._has_los_locked(player, base))

    def interact(self, game, player, base_id, now):
        if not isinstance(base_id, str) or base_id not in self.bases or player.casting:
            return
        base = self.bases[base_id]
        if player.is_bot:
            if player.shapeshift_form:
                tactics.cancel_buff(game, player, f"druid_{player.shapeshift_form}_form", now, True)
            if now < player.stealth_until:
                tactics.cancel_buff(game, player, "rogue_vanish", now, True)
        if not self._eligible(game, player, base, now):
            return
        player.mount_health = 0
        verb = "Defend" if player.team == base.owner else "Assault"
        player.casting = dict(abilityId=CAPTURE, base=base_id, name=f"{verb} {base.name}", startAt=now,
                              endAt=now + OPEN_SECONDS, duration=OPEN_SECONDS, x=player.x, z=player.z)

    def _open(self, game, player, base, at):
        # Both teams can open a neutral banner at the same time. The later
        # counter starts a new minute. A duplicate friendly cast gives no credit.
        if not base.available(player.team):
            return
        if base.owner == player.team:
            base.attacker, base.deadline = None, 0
            player.flag_returns += 1
            action = "defend"
        else:
            base.attacker, base.deadline = player.team, at + SECURE_SECONDS
            player.flag_captures += 1
            action = "assault"
        player.honor += 5
        game._emit_locked(dict(type="base", action=action, sourceId=player.id, team=player.team, base=base.id))

    def _adjust_rates(self, at):
        for team in TEAMS:
            count = sum(b.owner == team and not b.attacker for b in self.bases.values())
            previous = self.counts[team]
            if count == previous:
                continue
            # Keep time already spent in the current team interval. Never turn
            # an old slow interval into a backlog of instant five-base ticks.
            waited = at + RATES[previous][1] - self.next_score[team] if previous else 0
            self.next_score[team] = max(at, at + RATES[count][1] - waited) if count else math.inf
            self.counts[team] = count

    def _advance(self, game, now):
        pending = []
        for p in game.players.values():
            if not opening(p):
                continue
            cast = p.casting
            base = self.bases[cast["base"]]
            if not self._eligible(game, p, base, now) or (p.x, p.z) != (cast["x"], cast["z"]):
                stop_cast(p, now)
            elif cast["endAt"] <= now:
                pending.append((cast["endAt"], p.id, base))
        pending.sort(reverse=True)
        # Process due events in time order, even after a delayed server frame.
        # A defense must *finish* strictly before the opposing claim matures.
        while True:
            secure = min((b.deadline for b in self.bases.values() if b.attacker), default=math.inf)
            at = min(secure, *self.next_score.values(), pending[-1][0] if pending else math.inf)
            if at > now:
                break
            for team in TEAMS:
                if self.next_score[team] <= at:
                    amount, interval = RATES[self.counts[team]]
                    self.scores[team] = min(self.goal, self.scores[team] + amount)
                    self.next_score[team] += interval
            if max(self.scores.values()) >= self.goal:
                break
            for b in self.bases.values():
                if b.attacker and b.deadline <= at:
                    b.owner, b.attacker, b.deadline = b.attacker, None, 0
                    game._emit_locked(dict(type="base", action="secure", team=b.owner, base=b.id))
            while pending and pending[-1][0] <= at:
                _, player_id, base = pending.pop()
                player = game.players[player_id]
                stop_cast(player, at)
                self._open(game, player, base, at)
            self._adjust_rates(at)

    def tick(self, game, now):
        if now < game.gates_open_at:
            return
        self._advance(game, now)
        self._tick_revivals(game, now)
        for pickup in self.pickups:
            if 0 < pickup.ready_at <= now:
                pickup.ready_at = 0
                pickup.kind = random.choice(tuple(BONUSES))
        self._tick_pickups(game, now)

    def debug_advance(self, game, now, seconds):
        """Test-mode only. Exercise the real timers without simulating combat."""
        game.gates_open_at -= seconds
        for p in game.players.values():
            if opening(p):
                p.casting["endAt"] -= seconds
        for b in self.bases.values():
            if b.attacker:
                b.deadline -= seconds
        for team in TEAMS:
            self.next_score[team] -= seconds
        for pickup in self.pickups:
            if pickup.ready_at > 0:
                pickup.ready_at = max(.001, pickup.ready_at - seconds)
        self.tick(game, now)
