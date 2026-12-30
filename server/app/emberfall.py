"""Emberfall Vale objectives. All mutations run under the PvP match lock."""
from __future__ import annotations

import math
from dataclasses import dataclass

from . import tactics
from .casting import stop_cast
from .inputs import is_moving

TEAMS = ("blue", "red")
CAPTURES_TO_WIN = 3
PICKUP_LOCK = 3
RETURN_AFTER = 15
RESET_AFTER = 12
WAVE = 30
FLAG_REACH = 5
VIEW_DISTANCE = 120
RECENT_DROP = "emberfall_recent_drop"
RESTORATION = "emberfall_restoration"
BERSERK = "emberfall_berserk"
WARHORSE = "emberfall_warhorse"
SADDLE_SECONDS = 2.
DISMOUNT_FRACTION = .20
BONUSES = {  # active seconds, respawn seconds
    "speed": (10, 150),
    "restoration": (10, 20),
    "berserk": (60, 120),
}
BOUNDS = {"minX": -200, "maxX": 240, "minZ": -360, "maxZ": 370}
CALLSIGNS = {
    "blue": ("Aliselle", "Thornward", "Kestrel", "Fenwyn", "Duskwhisper", "Emric", "Linnet",
             "Valehart", "Sylven", "Ashlight", "Solmere", "Iona", "Dawnarrow", "Whitespire"),
    "red": ("Korvik", "Ashfang", "Thraz", "Emberhide", "Dreka", "Brimscar", "Rukhar",
            "Korga", "Cindermaw", "Mornak", "Varesh", "Sootbane", "Wildtalon", "Orskar"),
}


@dataclass
class Point:
    x: float
    y: float
    z: float

    def follow(self, actor):
        self.x, self.y, self.z = actor.x, actor.y, actor.z

    def position(self):
        return dict(x=round(self.x, 2), y=round(self.y, 2), z=round(self.z, 2))


@dataclass
class Flag(Point):
    team: str
    state: str = "home"
    carrier_id: str | None = None
    ready_at: float = 0

    @property
    def buff(self):
        return "emberfall_flag_" + self.team

    def snapshot(self, now):
        return dict(team=self.team, state=self.state, carrierId=self.carrier_id,
                    remaining=max(0, round(self.ready_at - now, 1)), **self.position())


@dataclass
class Pickup(Point):
    kind: str
    ready_at: float = 0

    def snapshot(self, now):
        return dict(kind=self.kind, remaining=max(0, round(self.ready_at - now, 1)), **self.position())

    def collect(self, game, player, now):
        key = "emberfall_" + self.kind
        duration, respawn = BONUSES[self.kind]
        self.ready_at = now + respawn
        if self.kind == "speed":
            tactics.apply_stats(game, player, player, key, {"moveSpeed": 2}, duration, now, True)
        else:
            if self.kind == "restoration":
                player.hots[:] = [hot for hot in player.hots if hot["abilityId"] != key]
                player.hots.append(dict(abilityId=key, sourceId=player.id, nextTick=now + 1,
                                        endAt=now + duration, ticksLeft=duration, fraction=.10,
                                        mana=game.classes[player.class_id]["resourceType"] == "mana"))
            game._status_locked(player, player, key, "buff", duration)
        game._emit_locked(dict(type="pickup", kind=self.kind, sourceId=player.id, targetId=player.id,
                               abilityId=key, **self.position()))


# Spawn rows face down the valley, with separate side paths for each graveyard.
STARTS = {"blue": Point(-1.87, 52.02, 299.53), "red": Point(46.28, 45.54, -286.67)}
GRAVES = {"blue": Point(-74.79, 43.16, 195.33), "red": Point(92.51, 40.84, -190.86)}


def spawn(game, player, index, graveyard=False):
    point = (GRAVES if graveyard else STARTS)[player.team]
    facing = -1 if player.team == "blue" else 1
    column = (0, -1, 1, -2, 2)[index % 5]
    player.x = point.x + column * 1.8
    player.z = point.z - facing * (index // 5 % 4) * 1.8
    player.y = game._surface_height_locked(player.x, player.z, point.y)
    player.facing = math.pi if player.team == "blue" else 0


def immune(player, now):
    return player.shield > 10000 and now < player.shield_until


class Battleground:
    stands = {"blue": Point(-1.32, 52.60, 320.42), "red": Point(46.17, 46.20, -303.49)}

    def __init__(self):
        self.scores = dict.fromkeys(TEAMS, 0)
        self.flags = {side: Flag(point.x, point.y, point.z, side) for side, point in self.stands.items()}
        self.pickups = [
            Pickup(9.29, 42.64, 229.93, "speed"), Pickup(32.05, 35.90, -214.83, "speed"),
            Pickup(-70.85, 13.23, 97.51, "restoration"), Pickup(126.34, 16.52, -109.55, "restoration"),
            Pickup(101.21, 14.75, 100.09, "berserk"), Pickup(-80.29, 6.84, -80.31, "berserk"),
        ]
        self.wave = 0
        self.finished_at = None
        self.routes = {}  # Per-bot paths are invalid after a death or rematch.
        self.trails = {}

    def snapshot(self, now, elapsed):
        return dict(scores=self.scores.copy(), flags=[f.snapshot(now) for f in self.flags.values()],
                    pickups=[p.snapshot(now) for p in self.pickups],
                    respawnIn=math.ceil(WAVE - elapsed % WAVE))

    def carried(self, player):
        return next((f for f in self.flags.values() if f.carrier_id == player.id), None)

    def toggle_mount(self, game, player, now):
        if player.dead or player.spectator or player.disconnected_at is not None:
            return
        if player.mounted:
            player.mount_health = 0
            return
        if player.casting and player.casting["abilityId"] == WARHORSE:
            stop_cast(player, now)
            return
        if self.carried(player):
            return game._reject_cast_locked(player, WARHORSE, "flag")
        if player.casting or player.charge:
            return game._reject_cast_locked(player, WARHORSE, "casting")
        if now < max(player.stun_until, player.fear_until):
            return game._reject_cast_locked(player, WARHORSE, "stunned")
        if tactics.silenced(player, now):
            return game._reject_cast_locked(player, WARHORSE, "silenced")
        if tactics.frozen(player, now):
            return game._reject_cast_locked(player, WARHORSE, "rooted")
        if is_moving(player.input) or now < player.jump_until:
            return game._reject_cast_locked(player, WARHORSE, "moving")
        player.casting = dict(abilityId=WARHORSE, name="Warhorse", startAt=now, endAt=now + SADDLE_SECONDS,
                              duration=SADDLE_SECONDS, swingFrom=max(now, game.gates_open_at or 0))

    def finish_mount(self, game, player, now):
        if (self.carried(player) or is_moving(player.input) or tactics.frozen(player, now)
                or now < max(player.stun_until, player.fear_until, player.jump_until)):
            return
        if player.shapeshift_form:
            tactics.cancel_buff(game, player, f"druid_{player.shapeshift_form}_form", now, True)
        if now < player.stealth_until:
            tactics.cancel_buff(game, player, "rogue_vanish", now, True)
        player.mount_health = DISMOUNT_FRACTION * player.stats["maxHealth"]

    def follow_owner(self, game, owner, pet, x, z):
        """Follow recent footsteps when a corner cuts off a companion's direct path."""
        distance = game._distance(owner, pet)
        if distance > 25:
            # Recover a pet stranded on another level by a drop or teleport.
            pet.x, pet.y, pet.z = owner.x, owner.y, owner.z
        elif distance > 2 and not game._has_los_locked(owner, pet):
            for point in reversed(self.trails.get(owner.id, ())):
                if game._distance(pet, point) > .6 and game._has_los_locked(pet, point):
                    return point.x, point.z
        return x, z

    def interact(self, game, player, team, now):
        if (game.match_state != "running" or now < (game.gates_open_at or 0) or team not in TEAMS
                or player.dead or player.spectator or player.disconnected_at is not None
                or now < max(player.stun_until, player.fear_until) or immune(player, now)):
            return
        flag = self.flags[team]
        if (flag.state not in ("home", "dropped") or game._distance(player, flag) > FLAG_REACH
                or not game._has_los_locked(player, flag)):
            return
        if team == player.team:
            if flag.state == "dropped":
                self._return(game, flag, player)
            return
        if tactics.active(player, RECENT_DROP, now):
            return
        if player.is_bot:
            if player.shapeshift_form:
                tactics.cancel_buff(game, player, f"druid_{player.shapeshift_form}_form", now, True)
            if now < player.stealth_until:
                tactics.cancel_buff(game, player, "rogue_vanish", now, True)
        if player.shapeshift_form or now < player.stealth_until:
            return
        player.mount_health = 0
        if player.casting and player.casting["abilityId"] == WARHORSE:
            stop_cast(player, now)
        flag.state, flag.carrier_id, flag.ready_at = "carried", player.id, 0
        flag.follow(player)
        game._emit_locked(dict(type="flag", action="pickup", team=team, sourceId=player.id))

    def drop(self, game, player, now):
        flag = self.carried(player)
        if not flag:
            return
        flag.follow(player)
        flag.state, flag.carrier_id, flag.ready_at = "dropped", None, now + RETURN_AFTER
        if not player.dead:
            game._status_locked(player, player, RECENT_DROP, "debuff", PICKUP_LOCK)
        game._emit_locked(dict(type="flag", action="drop", team=flag.team, sourceId=player.id))

    def _return(self, game, flag, player=None):
        flag.follow(self.stands[flag.team])
        flag.state, flag.carrier_id, flag.ready_at = "home", None, 0
        if player:
            player.flag_returns += 1
            player.honor += 5
        game._emit_locked(dict(type="flag", action="return", team=flag.team,
                               sourceId=player.id if player else None))

    def _capture(self, game, flag, player, now):
        self.scores[player.team] += 1
        player.flag_captures += 1
        for teammate in game.players.values():
            if teammate.team == player.team and not teammate.spectator and not teammate.surrendered:
                teammate.honor += 35
        game._emit_locked(dict(type="flag", action="capture", team=flag.team, sourceId=player.id))
        for other in self.flags.values():
            other.follow(self.stands[other.team])
            other.state, other.carrier_id, other.ready_at = "resetting", None, now + RESET_AFTER

    def tick(self, game, now):
        if now < game.gates_open_at:
            return
        for owner in game.players.values():
            if owner.bond.demon or owner.battle.summons:
                trail = self.trails.setdefault(owner.id, [])
                if not trail or game._distance(owner, trail[-1]) >= 1.5:
                    trail.append(Point(owner.x, owner.y, owner.z))
                    del trail[:-18]
            else:
                self.trails.pop(owner.id, None)
        wave = int(game._arena_elapsed(now) // WAVE)
        if wave > self.wave:
            self.wave = wave
            slots = dict.fromkeys(TEAMS, 0)
            for p in game.players.values():
                if p.dead and not p.surrendered and not p.spectator and p.disconnected_at is None:
                    spawn(game, p, slots[p.team], graveyard=True)
                    slots[p.team] += 1
                    p.dead = False
                    p.hp = p.stats["maxHealth"]
                    p.resource = p.stats["maxResource"] if game.classes[p.class_id]["startingResource"] else 0
                    p.auto_attack_at = now + p.stats["autoAttackInterval"]
                    game._emit_locked(dict(type="revive", sourceId=p.id, targetId=p.id, amount=round(p.hp, 1)))
        for flag in self.flags.values():
            if flag.state == "resetting" and flag.ready_at <= now:
                for other in self.flags.values():
                    other.state, other.ready_at = "home", 0
                game._emit_locked(dict(type="flag", action="reset", team=flag.team))
            elif flag.state == "dropped" and flag.ready_at <= now:
                self._return(game, flag)
            elif flag.carrier_id:
                carrier = game.players[flag.carrier_id]
                flag.follow(carrier)
                if carrier.dead or carrier.disconnected_at is not None or immune(carrier, now) or now < carrier.stealth_until:
                    self.drop(game, carrier, now)
        # All returns resolve before capture, independent of the team's iteration order.
        for flag in self.flags.values():
            if flag.carrier_id:
                carrier = game.players[flag.carrier_id]
                own = self.flags[carrier.team]
                if own.state == "home" and game._distance(carrier, own) <= FLAG_REACH and game._has_los_locked(carrier, own):
                    self._capture(game, flag, carrier, now)
        for pickup in self.pickups:
            if pickup.ready_at > now:
                continue
            for player in game.players.values():
                if (not player.dead and not player.spectator and player.disconnected_at is None
                        and game._distance(player, pickup) <= 3 and game._has_los_locked(player, pickup)):
                    pickup.collect(game, player, now)
                    break
