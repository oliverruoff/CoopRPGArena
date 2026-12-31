"""Emberfall Vale objectives. All mutations run under the PvP match lock."""
from __future__ import annotations

from dataclasses import dataclass

from . import battleground, emberfall_nav, tactics
from .battleground import BONUSES, FLAG_REACH, TEAMS, WARHORSE, Pickup, Point, immune
from .casting import stop_cast

CAPTURES_TO_WIN = 3
PICKUP_LOCK = 3
RETURN_AFTER = 15
RESET_AFTER = 12
RECENT_DROP = "emberfall_recent_drop"
BOUNDS = {"minX": -200, "maxX": 240, "minZ": -360, "maxZ": 370}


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


# Spawn rows face down the valley, with separate side paths for each graveyard.
STARTS = {"blue": Point(-1.87, 52.02, 299.53), "red": Point(46.28, 45.54, -286.67)}
GRAVES = {"blue": Point(-74.79, 43.16, 195.33), "red": Point(92.51, 40.84, -190.86)}


class Battleground(battleground.Battleground):
    goal = CAPTURES_TO_WIN
    nav = emberfall_nav
    stands = {"blue": Point(-1.32, 52.60, 320.42), "red": Point(46.17, 46.20, -303.49)}

    def __init__(self):
        super().__init__()
        self.flags = {side: Flag(point.x, point.y, point.z, side) for side, point in self.stands.items()}
        self.pickups = [
            Pickup(9.29, 42.64, 229.93, "speed"), Pickup(32.05, 35.90, -214.83, "speed"),
            Pickup(-70.85, 13.23, 97.51, "restoration"), Pickup(126.34, 16.52, -109.55, "restoration"),
            Pickup(101.21, 14.75, 100.09, "berserk"), Pickup(-80.29, 6.84, -80.31, "berserk"),
        ]

    def spawn(self, game, player, index, graveyard=False):
        battleground.spawn_at(game, player, index, (GRAVES if graveyard else STARTS)[player.team])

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
        self._tick_revivals(game, now)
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
        self._tick_pickups(game, now)
