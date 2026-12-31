"""Battleground objective decisions. Casting, healing and combat use bots.py."""
from dataclasses import dataclass
import math

from . import emberfall_nav as nav
from .emberfall import FLAG_REACH, Point


@dataclass
class Order:
    goal: object
    committed: bool = False
    stop: float = 1.5
    carrier: bool = False


# The two sally ports open onto different flanks of the valley.
RAMPS = {"blue": Point(76, 31.9, 185), "red": Point(-46, 20.04, -174)}


def orders(game, bot, now, healer):
    bg = game.bg
    own = bg.flags[bot.team]
    other = bg.flags["blue" if bot.team == "red" else "red"]
    distance = game._distance
    for flag in (own, other):
        if (flag.state == "dropped" or flag is other and flag.state == "home") and distance(bot, flag) <= FLAG_REACH:
            bg.interact(game, bot, flag.team, now)

    # Keep a raiding party even while a fight is going on in midfield.
    # Assign ranks consistently, so deaths don't make every bot change tasks.
    team = [p for p in game.players.values() if p.team == bot.team and not p.spectator and not p.surrendered]
    squad = [p for p in team if p.is_bot]
    squad.sort(key=lambda p: (p.bot_role == "healer", p.class_id not in ("rogue", "druid", "hunter")))
    rank = squad.index(bot)
    runner = rank < max(1, len(squad)//3)
    carrying = other.carrier_id == bot.id
    friendly = game.players.get(other.carrier_id)
    thief = game.players.get(own.carrier_id)
    stand = bg.stands[bot.team]

    if own.state == "dropped" and distance(bot, own) < 28:
        return Order(own, True)
    if other.state == "dropped" and distance(bot, other) < 38:
        return Order(other, True)
    if carrying:
        # A lone player has to recover their own flag as well.
        if thief and len(team) == 1:
            return Order(thief, carrier=True)
        for pickup in bg.pickups:
            if (pickup.kind == "speed" and now >= pickup.ready_at and
                    distance(bot, pickup) < 25 and abs(pickup.y-bot.y) < 6
                    and distance(pickup, stand) < distance(bot, stand)+2):
                return Order(pickup, True, 0, True)
        return Order(stand, distance(bot, stand) > 4, 2.5, True)

    if own.state == "dropped":
        return Order(own, True)
    if friendly:
        # Keep a limited escort even when both flags are out. Once our
        # carrier is safe at the stand, send more people on the return.
        escort = distance(bot, friendly)
        guards = [p for p in squad if p != friendly]
        guards.sort(key=lambda p: (p.bot_role != "healer", p.class_id not in ("priest", "shaman", "paladin", "druid")))
        slots = max(0, len(squad)//4 if distance(friendly, stand) < 40 else len(squad)//3)
        if not thief or bot in guards[:slots]:
            return Order(friendly, escort > 15, 5 if healer else 3)
    if thief and (not runner or friendly or distance(bot, thief) < 48 or len(squad) == 1):
        return Order(thief, distance(bot, thief) > 24)
    if other.state == "dropped":
        return Order(other, True)

    # Commit to short, useful detours. Stay on the right floor of the tunnel.
    side = 1 if bot.team == "blue" else -1
    for pickup in bg.pickups:
        if pickup.ready_at > now or abs(bot.y-pickup.y) > 6:
            continue
        d = distance(bot, pickup)
        if pickup.kind == "speed" and runner and d < 24 and (pickup.z-bot.z)*side < 2:
            return Order(pickup, True, 0)
        if pickup.kind == "restoration" and d < 32 and bot.hp < bot.stats["maxHealth"]*.55:
            return Order(pickup, True, 0)
        if pickup.kind == "berserk" and d < 34 and rank % 4 == 2:
            return Order(pickup, False, 0)

    ramp = RAMPS[bot.team]
    if rank % 4 == 2 and (bot.z-ramp.z)*side > 4 and len(squad) >= 4:
        return Order(ramp)

    # Spread out after emerging from the tunnel. A rotating flank changes
    # sides after each point or death, independently of class and loadout.
    if 18 < bot.z*side < 110 and len(squad) > 1:
        lane = (rank + sum(bg.scores.values()) + bot.deaths) % 4
        x = (7, 42, -48, 0)[lane]
        return Order(Point(x, nav.surface(x, 0, 7), 0), runner)
    return Order(other, runner or distance(bot, other) < 15)


def advance(game, bot, order, goal=None, in_range=False):
    """Route to a combat target unless the current objective takes precedence."""
    if goal is None or order.committed:
        goal = order.goal
        if game._distance(bot, goal) <= order.stop:
            return 0, 0
    elif in_range:
        return 0, 0
    navigation = game.bg.nav
    dx, dz = navigation.direction(game.bg.routes, bot, goal)
    length = math.hypot(dx, dz)
    if length <= 2 or order.carrier:
        return dx, dz
    # Fan out on straight runs instead of standing inside a teammate.
    # Limit correction to the lateral axis so tight corners remain passable.
    ux, uz = dx/length, dz/length
    lateral = 0
    for p in game.players.values():
        if p is bot or p.team != bot.team or p.dead or p.spectator or abs(p.y-bot.y) > 2:
            continue
        x, z = bot.x-p.x, bot.z-p.z
        if x*x+z*z < 4:
            cross = z*ux-x*uz
            lateral += math.copysign((2-abs(cross))*.27, cross or (1 if p.id < bot.id else -1))
    lateral = min(.55, max(-.55, lateral))
    if lateral and navigation.inside(bot.x+ux-uz*lateral, bot.z+uz+ux*lateral):
        return ux-uz*lateral, uz+ux*lateral
    return dx, dz
