"""Reproducible, offline PvE smoke benchmark. Run with python3 simulate_pve.py."""

import argparse
import asyncio
import math
import random
from types import SimpleNamespace
from unittest.mock import patch

from app.encounters import in_danger
from app.game import Game, Player


SPELL_ORDER = {
    "warrior": ["thunder_clap", "whirlwind", "shield_wall", "taunting_blow", "concussive_slam"],
    "priest": ["smite", "sanctify", "renew"],
    "mage": ["meteor", "frost_nova", "frostbolt"],
    "hunter": ["multishot", "quick_shot", "adrenaline"],
    "shaman": ["chain_lightning", "healing_stream_totem", "frost_shock"],
    "paladin": ["divine_storm", "flash_of_light"],
    "druid": ["starfall", "rejuvenation"],
    "rogue": ["blade_flurry", "kidney_shot"],
}
DIRECTIONS = [(0, 0)] + [(math.cos(i * math.tau / 8), math.sin(i * math.tau / 8)) for i in range(8)]
DEFAULT_TEAMS = ["warrior", "warrior,priest,hunter", "warrior,priest,hunter,mage,rogue"]


def choose_rewards(game: Game, player: Player) -> None:
    if player.pending_upgrades:
        choices = {upgrade["id"] for upgrade in player.pending_upgrades}
        spells = [f"learn:{player.class_id}_{s}" for s in SPELL_ORDER[player.class_id]]
        fallback = "max_health" if player.level % 2 else "attack_speed"
        game._choose_upgrade_locked(player, next((spell for spell in spells if spell in choices), fallback))
    if player.legacy.run.offers:
        player.legacy.equip(player, player.legacy.run.offers[0]["offer"])


async def act(game: Game, player: Player, now: float, reaction: float) -> None:
    if player.dead:
        return
    choose_rewards(game, player)
    if not game.enemies:
        player.input = {}
        return

    def blocked(enemy):
        return game._line_of_sight_blocked_locked(player.x, player.z, enemy.x, enemy.z)

    target = min(game.enemies.values(), key=lambda e: (blocked(e), game._distance(player, e)))
    warnings = [e for e in game.ground_effects if e.get("telegraph") and now >= e["impactAt"] - e["duration"] + reaction]
    speed = player.stats["moveSpeed"]

    def penalty(direction):
        # Greedy local movement. No pathfinding, aim prediction or knowledge of future attacks.
        dx, dz = direction
        x, z = player.x + dx * speed * .2, player.z + dz * speed * .2
        if math.hypot(x, z) > 27 or any(math.hypot(x - o["x"], z - o["z"]) < o["radius"] + .54 for o in game.map_objects):
            return 5000
        score = max(0, math.hypot(x - target.x, z - target.z) - .88 * player.stats["autoAttackRange"])
        for zone in warnings:
            shift = speed * min(zone["impactAt"] - now, .65)
            if in_danger(zone, player.x + dx * shift, player.z + dz * shift):
                score += 100
        return score + (.15 if dx or dz else 0)

    dx, dz = min(DIRECTIONS, key=penalty)
    movement = {"left": dx < -.2, "right": dx > .2, "up": dz > .2, "down": dz < -.2}
    await game.handle_message(player.id, {"type": "input", "movement": movement})
    await game.handle_message(player.id, {"type": "select_target", "targetId": target.id})
    if now < player.global_cooldown_until or player.casting or blocked(target):
        return
    ally = min((p for p in game.players.values() if not p.dead), key=lambda p: p.hp / p.stats["maxHealth"])
    for spell in player.abilities[1:] + player.abilities[:1]:
        ability = game.abilities[spell]
        if (dx or dz) and ability.get("castTime", 0):
            continue
        if now < player.cooldowns.get(spell, 0) or game._ability_cost_locked(player, ability) > player.resource:
            continue
        if ability["targetType"] == "ally":
            if ally.hp > .72 * ally.stats["maxHealth"]:
                continue
            await game.handle_message(player.id, {"type": "select_target", "targetId": ally.id})
        if ability["targetType"] == "enemy" and game._distance(player, target) > ability["range"]:
            continue
        if (ability["targetType"] == "self" and game._distance(player, target) > 3.2
                and spell not in ("hunter_adrenaline", "shaman_healing_stream_totem")):
            continue
        await game.handle_message(player.id, {"type": "cast_ability", "abilitySlot": player.ability_slots[spell],
                                              "groundPosition": {"x": target.x, "z": target.z}})
        break


async def run(team: list[str], seed: int, waves: int, reaction: float) -> None:
    random.seed(seed)
    now = 1000.0
    # Patch the game module's clock only. The event loop retains its real wall clock.
    with patch("app.game.time", SimpleNamespace(monotonic=lambda: now)):
        game = Game()
        for kind in team:
            player = game.add_player_locked()
            await game.handle_message(player.id, {"type": "select_class", "classId": kind})
            third = "armor" if kind in ("warrior", "rogue") else "resource_efficiency"
            for stat in ("max_health", "attack_speed", third):
                game._choose_lobby_upgrade_locked(player, stat)
        game._start_match_locked()
        outcome = "timeout"
        for frame in range(20 * 180 * waves):
            now = 1000 + frame * .05
            await game.tick()
            if game.match_state == "defeat":
                outcome = f"wipe {game.wave['number']}"
                break
            if game.wave["number"] == waves and game.wave["state"] == "break":
                outcome = f"beat {waves}"
                break
            if frame % 4 == 0:
                for p in game.players.values():
                    await act(game, p, now, reaction)
        mode = "ignore" if math.isinf(reaction) else f"{reaction:.2f}s"
        players = list(game.players.values())
        print(f"| {', '.join(team)} | {mode} | {outcome} | {players[0].legacy.run.waves} | "
              f"{now - 1000:.0f} | {sum(p.damage_taken for p in players):.0f} | "
              f"{sum(p.healing_done for p in players):.0f} | {sum(p.deaths for p in players)} |", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=22)
    parser.add_argument("--waves", type=int, default=15)
    parser.add_argument("--reaction", type=float, default=.45, help="Seconds after warning before reacting")
    parser.add_argument("--team", action="append", help="Comma-separated class IDs. Repeat to compare multiple teams.")
    args = parser.parse_args()
    if args.waves < 1 or args.reaction < 0:
        parser.error("Use a positive number of waves and a nonnegative reaction time.")
    print("| Party | Reaction | Outcome | Clears | Seconds | Damage taken | Healing | Deaths |")
    print("|---|---|---|---:|---:|---:|---:|---:|")
    for names in args.team or DEFAULT_TEAMS:
        team = names.split(",")
        if len(team) > 5 or any(c not in SPELL_ORDER for c in team):
            parser.error("Supply 1–5 comma-separated class IDs.")
        for reaction in (math.inf, args.reaction):
            await run(team, args.seed, args.waves, reaction)


if __name__ == "__main__":
    asyncio.run(main())
