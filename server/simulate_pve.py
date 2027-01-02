"""Reproducible, offline PvE smoke benchmark. Run with python3 simulate_pve.py."""

import argparse
import asyncio
import math
import random
from types import SimpleNamespace
from unittest.mock import patch

from app import bots
from app.encounters import in_danger
from app.game import Game, Player, MAX_PARTY_SIZE


SPELL_ORDER = {
    "warrior": ["thunder_clap", "whirlwind", "shield_wall", "taunting_blow", "concussive_slam"],
    "priest": ["smite", "sanctify", "renew"],
    "mage": ["meteor", "frost_nova", "frostbolt"],
    "hunter": ["multishot", "quick_shot", "adrenaline"],
    "shaman": ["chain_lightning", "healing_stream_totem", "frost_shock"],
    "paladin": ["divine_storm", "flash_of_light"],
    "druid": ["starfall", "rejuvenation"],
    "rogue": ["blade_flurry", "kidney_shot"],
    "warlock": ["summon_imp", "corruption", "immolate", "soul_harvest"],
    "deathknight": ["blood_presence", "howling_blast", "bone_aegis"],
}
# Keep the original eight-class comparison reproducible unless explicitly opted in.
TACTICS = {
    "warrior": ["spell_reflection", "intervene"],
    "hunter": ["call_wolf", "hunters_mark"],
    "priest": ["shadow_word_pain", "vampiric_embrace", "mind_flay"],
    "mage": ["mirror_image", "polymorph"],
    "rogue": ["dismantle", "blind"],
    "druid": ["cyclone", "wild_charge"],
    "shaman": ["spirit_wolves", "grounding_totem"],
    "paladin": ["blessing_of_kings", "hand_of_freedom"],
    "deathknight": ["army_of_the_dead", "death_pact"],
    "warlock": ["summon_succubus", "demonic_circle"],
}
DIRECTIONS = [(0, 0)] + [(math.cos(i * math.tau / 8), math.sin(i * math.tau / 8)) for i in range(8)]
DEFAULT_TEAMS = ["warrior", "warrior,priest,hunter", "warrior,priest,hunter,mage,rogue"]


def choose_rewards(game: Game, player: Player, tactics: bool = False) -> None:
    if player.pending_upgrades:
        choices = {upgrade["id"] for upgrade in player.pending_upgrades}
        order = SPELL_ORDER[player.class_id]
        if tactics:
            order = TACTICS[player.class_id] + [s for s in order if s != "summon_imp"]
        spells = [f"learn:{player.class_id}_{s}" for s in order]
        fallback = "max_health" if player.level % 2 else "attack_speed"
        priority = [*spells, fallback, "attack_power" if player.stats["attackPower"] else "spell_power",
                    "crit", "armor", "cooldown_reduction", "regen", "resource_efficiency"]
        game._choose_upgrade_locked(player, next((key for key in priority if key in choices), min(choices)))
    if player.legacy.run.offers:
        player.legacy.equip(player, player.legacy.run.offers[0]["offer"])


async def act(game: Game, player: Player, now: float, reaction: float, tactics: bool = False) -> None:
    if player.dead:
        return
    choose_rewards(game, player, tactics)
    if game.wave_event and math.isfinite(reaction) and (step := game.wave_event.dodge(player, now, bots.DIRECTIONS)):
        bots.steer(player, *step)
        return
    if not game.enemies:
        bots.steer(player, 0, 0)
        return

    def blocked(enemy):
        return game._line_of_sight_blocked_locked(player.x, player.z, enemy.x, enemy.z)

    targets = list(game.enemies.values())
    if tactics:
        targets = [e for e in targets if now >= e.stun_until] or targets
    target = min(targets, key=lambda e: (blocked(e), game._distance(player, e)))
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
        pets = player.battle.summons
        if ((spell == "warlock_summon_imp" and player.bond.pet)
                or (spell == "deathknight_blood_presence" and player.bond.presence)):
            continue
        if spell in {"hunter_call_wolf", "warlock_summon_succubus"} and any(s.ability == spell for s in pets):
            continue
        if spell == "warlock_demonic_circle" and any(s.kind == "circle" for s in pets):
            if player.hp > player.stats["maxHealth"] * .5 or not warnings:
                continue
        if spell == "deathknight_death_pact" and player.hp > player.stats["maxHealth"] * .7:
            continue
        if ability["targetType"] in {"enemy", "hybrid"} and game._distance(player, target) > ability["range"]:
            continue
        if spell in {"mage_polymorph", "druid_cyclone", "rogue_blind"}:
            secondary = next((e for e in targets if e != target and not e.boss and now >= e.stun_until
                              and not blocked(e) and game._distance(player, e) <= ability["range"]), None)
            if not secondary:
                continue
            await game.handle_message(player.id, {"type": "select_target", "targetId": secondary.id})
        if ability["targetType"] == "ally":
            recipient = ally
            if spell == "paladin_blessing_of_kings":
                recipient = next((p for p in game.players.values() if not p.dead and game._distance(player, p) <= ability["range"]
                                  and not blocked(p) and not any(e["abilityId"] == spell and e["endAt"] > now
                                                                for e in p.active_effects)), None)
                if recipient is None:
                    continue
            elif ally.hp > .72 * ally.stats["maxHealth"] and spell != "paladin_hand_of_freedom":
                continue
            await game.handle_message(player.id, {"type": "select_target", "targetId": recipient.id})
        if (ability["targetType"] == "self" and game._distance(player, target) > 3.2
                and spell not in ("hunter_adrenaline", "shaman_healing_stream_totem", "warlock_summon_imp")
                and ability["effects"][0]["type"] != "tactical"):
            continue
        await game.handle_message(player.id, {"type": "cast_ability", "abilitySlot": player.ability_slots[spell],
                                              "groundPosition": {"x": target.x, "z": target.z}})
        break


async def run(team: list[str], seed: int, waves: int, reaction: float, tactics: bool = False) -> None:
    random.seed(seed)
    now = 1000.0
    # Class duels use the arena's spell timers. Keep both on the simulation
    # clock without changing the event loop's notion of time.
    clock = SimpleNamespace(monotonic=lambda: now)
    with patch("app.game.time", clock), patch("app.pvp_game.time", clock), patch("app.wave_duel.time", clock):
        game = Game()
        game.pickups.rng.seed(seed)
        for entry in team:
            kind, _, role = entry.partition(":")
            player = game.add_player_locked()
            await game.handle_message(player.id, {"type": "select_class", "classId": kind, "combatRole": role})
            third = "armor" if kind in ("warrior", "rogue") else "resource_efficiency"
            for stat in ("max_health", "attack_speed", third):
                game._choose_lobby_upgrade_locked(player, stat)
        game._start_match_locked()
        outcome = "timeout"
        seeded = None
        for frame in range(20 * 180 * waves):
            now = 1000 + frame * .05
            await game.tick()
            if game.wave_event and game.wave_event is not seeded:
                seeded = game.wave_event
                seeded.rng.seed(seed + game.wave["number"])
            if game.match_state == "defeat":
                outcome = f"wipe {game.wave['number']}"
                break
            if game.wave["number"] == waves and game.wave["state"] == "break":
                outcome = f"beat {waves}"
                break
            if frame % 4 == 0:
                for p in game.players.values():
                    await act(game, p, now, reaction, tactics)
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
    parser.add_argument("--tactics", action="store_true", help="Learn the new class skills first and exercise summons and buffs.")
    parser.add_argument("--team", action="append", help="Comma-separated class IDs. Add :tank to warrior or paladin. Repeat to compare teams.")
    args = parser.parse_args()
    if args.waves < 1 or args.reaction < 0:
        parser.error("Use a positive number of waves and a nonnegative reaction time.")
    print("| Party | Reaction | Outcome | Clears | Seconds | Damage taken | Healing | Deaths |")
    print("|---|---|---|---:|---:|---:|---:|---:|")
    for names in args.team or DEFAULT_TEAMS:
        team = names.split(",")
        if len(team) > MAX_PARTY_SIZE or any(c not in SPELL_ORDER and c not in ("warrior:tank", "paladin:tank") for c in team):
            parser.error(f"Supply 1–{MAX_PARTY_SIZE} comma-separated class IDs.")
        for reaction in (math.inf, args.reaction):
            await run(team, args.seed, args.waves, reaction, args.tactics)


if __name__ == "__main__":
    asyncio.run(main())
