"""Split the opening rush, hold a small garrison and rotate between objectives."""
from . import suncrest, tactics
from .battleground import FLAG_REACH
from .emberfall_bots import Order


def orders(game, bot, now, healer):
    bg, team = game.bg, bot.team
    squad = [p for p in game.players.values() if p.team == team and p.is_bot and not p.surrendered]
    # Keep healers in different groups, put the tank in the central fight.
    squad.sort(key=lambda p: (p.bot_role == "healer", p.bot_role == "tank"))
    rank = squad.index(bot)
    home, side, flank, far = (("stables", "mill", "mine", "farm") if team == "blue"
                              else ("farm", "mine", "mill", "stables"))
    lanes = (home, "forge", side, "forge", flank, home, side, "forge", flank, "forge", side, "forge", side, flank, "forge")
    primary = bg.bases[lanes[rank % len(lanes)]]
    distance = game._distance
    # Stay on duty after the first capture. Spare fighters respond to a
    # contested grave before reinforcing the nearest unfinished attack.
    guard = rank < min(4, len(squad)//3)
    exposed = [b for b in bg.bases.values() if b.available(team)]
    if not primary.available(team) and not guard and exposed:
        # Split reinforcements when all remaining objectives are enemy-owned.
        def urgency(base):
            defense = base.owner == team and base.attacker
            bonus = 230 if defense else 60 if not base.owner else 0
            return distance(bot, base) - bonus - (55 if rank % 4 == 3 and base.id == far else 0)
        primary = min(exposed, key=urgency)
    # Locally help with the banner the squad is passing, even when the
    # assigned destination is farther across the map.
    nearby = next((b for b in exposed if distance(bot, b) <= FLAG_REACH), None)
    if nearby:
        threatened = any(not p.dead and game._is_enemy_locked(bot, p) and distance(bot, p) < 19
                         and tactics.visible(bot, p, now) and game._has_los_locked(bot, p)
                         for p in game.players.values())
        busy = any(p.team == team and suncrest.opening(p) and p.casting["base"] == nearby.id
                   for p in game.players.values())
        if not busy and not threatened:
            bg.interact(game, bot, nearby.id, now)
            if bot.casting:
                return Order(nearby)
    # Short useful detours. Do not camp a bonus while it is on cooldown.
    for pickup in bg.pickups:
        if pickup.ready_at > now or distance(bot, pickup) > 16:
            continue
        if pickup.kind == "restoration" and bot.hp < bot.stats["maxHealth"]*.55:
            return Order(pickup, True, 0)
        if pickup.kind == "speed" and distance(bot, primary) > 45:
            return Order(pickup, True, 0)
        if pickup.kind == "berserk" and not healer:
            return Order(pickup, False, 0)
    # Give the first assault priority over chasing a distant skirmish.
    rush = rank < 3 and distance(bot, primary) > 32 and not primary.owner
    return Order(primary, rush, 2 if primary.available(team) else 5+rank % 5)
