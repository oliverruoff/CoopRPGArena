"""Shared placement and one-use restoration for conjured food."""
import math
from copy import copy
from uuid import uuid4

from . import combat_stats


def conjure_rolls(source, effect, now, resolve):
    rolls = []
    # Try the two front diagonals first, then rotate around walls and arena edges.
    for angle in (-45, 45, -90, 90, -135, 135, 0, 180, -22, 22, -68, 68):
        point = copy(source)
        direction = source.facing + math.radians(angle)
        point.x += 2 * math.sin(direction)
        point.z += 2 * math.cos(direction)
        if not resolve(point) or math.hypot(point.x - source.x, point.z - source.z) < 1.25:
            continue
        if rolls and math.hypot(point.x - rolls[0]["x"], point.z - rolls[0]["z"]) < 1.85:
            continue
        rolls.append({"id": uuid4().hex, "type": "cinnamon_roll", "abilityId": "mage_conjure_food",
                      "sourceId": source.id, "x": point.x, "y": getattr(point, "y", 0), "z": point.z,
                      "radius": effect["radius"], "expiresAt": now + effect["duration"]})
        if len(rolls) == 2:
            break
    return rolls


def collect_roll(game, roll, source, now, visible):
    effect = game.abilities[roll["abilityId"]]["effects"][0]
    for player in game.players.values():
        if player.dead or player.spectator or player.disconnected_at is not None:
            continue
        if getattr(player, "team", None) != getattr(source, "team", None):
            continue
        if abs(getattr(player, "y", 0) - roll["y"]) > 1.2:
            continue
        if math.hypot(player.x - roll["x"], player.z - roll["z"]) > roll["radius"] or not visible(player):
            continue
        mana_user = game.classes[player.class_id]["resourceType"] == "mana"
        if player.hp >= player.stats["maxHealth"] and (not mana_user or player.resource >= player.stats["maxResource"]):
            continue
        game.ground_effects.remove(roll)
        ability = roll["abilityId"]
        game._emit_locked({"type": "pickup", "abilityId": ability, "sourceId": source.id,
                           "targetId": player.id, "x": roll["x"], "z": roll["z"]})
        ticks = effect["ticks"]
        # Queue portions so two pickups never double the rate or discard unfinished ticks.
        start = max([now] + [h["endAt"] for h in player.hots if h["abilityId"] == ability])
        player.hots.append({"abilityId": ability, "sourceId": source.id, "nextTick": start + 1,
                            "endAt": start + ticks, "ticksLeft": ticks, "mana": mana_user,
                            "fraction": effect["restoreFraction"] / ticks})
        player.active_effects = [e for e in player.active_effects if e["abilityId"] != ability]
        player.active_effects.append({"id": ability, "abilityId": ability, "sourceId": source.id,
                                      "kind": "buff", "duration": start + ticks - now, "endAt": start + ticks})
        return


def tick_roll(game, player, hot, now):
    if player.dead:
        player.hots.remove(hot)
        return 0
    count = min(hot["ticksLeft"], int(now - hot["nextTick"]) + 1)
    if count <= 0 or now < hot["nextTick"]:
        return 0
    hot["ticksLeft"] -= count
    hot["nextTick"] += count
    if not hot["ticksLeft"]:
        player.hots.remove(hot)
    fraction = count * hot["fraction"]
    health = player.stats["maxHealth"]
    mana = player.stats["maxResource"]
    healed = max(0, min(health - player.hp, health * fraction))
    restored = max(0, min(mana - player.resource, mana * fraction)) if hot["mana"] else 0
    player.hp += healed
    player.resource += restored
    source = game.players.get(hot["sourceId"])
    combat_stats.credit_healing(source, player, healed)
    if healed or restored:
        game._emit_locked({"type": "heal", "sourceId": hot["sourceId"], "targetId": player.id,
                           "abilityId": hot["abilityId"], "amount": round(healed, 1), "mana": round(restored, 1)})
    return healed
