"""Offline Molten Core playthrough. Run with python server/simulate_molten.py.

The leader handles navigation and pulls. Companions, movement, targeting,
damage, resurrections and gates use the game server. Compare --roster trio
with --roster trio --no-dodge to isolate the damage Paladin's movement.
"""
import argparse
import asyncio
import math
import random
from unittest.mock import patch

from app import bots
from app.molten import MoltenCore

PARTY = [("damage", "hunter"), ("tank", "warrior"), ("healer", "priest"),
         ("damage", "mage"), ("healer", "druid"), ("tank", "paladin")]
TRIO = [("damage", "paladin"), ("tank", "warrior"), ("healer", "druid")]


def steer(game, hero, target):
    walking = math.dist((hero.x, hero.z), target) > .5
    hero.direction = game._approach_direction(hero, *target) if walking else None
    hero.input = {"up": True} if walking else {}


async def lead(game, hero, now, no_dodge=False):
    if hero.dead:
        return
    if game.stage == "gate":
        steer(game, hero, game.ritual.site if game.ritual.locked else (hero.x, hero.z))
    elif any(e.alerted for e in game.enemies.values()):
        if no_dodge:
            # Only the leader ignores warnings. Companions still react in
            # game.tick(), after this call returns. Keep pursuit and attacks.
            with patch.object(bots, "dodge", lambda *_: False):
                bots.drive(game, hero, now, False)
        else:
            game._dodge_boss_locked(hero, now)
            bots.drive(game, hero, now, False)
    else:
        bots.upgrade(game, hero)
        if game._tank_pull:
            return
        target = game._pull_target_locked(hero)
        if target and game._target_distance(hero, target) <= 16:
            await game.handle_message(hero.id, {"type": "raid_pull", "target": target.id})
            steer(game, hero, (hero.x, hero.z))
        else:
            steer(game, hero, game._destination())


async def run(seed, retries, minutes, roster, no_dodge=False, room=None):
    random.seed(seed)
    now = 10000.
    with patch("time.monotonic", lambda: now):
        game = MoltenCore()
        for i, (role, job) in enumerate(TRIO if roster.startswith("trio") else PARTY):
            if roster == "damage":
                role, job = "damage", ("hunter", "mage", "rogue", "warlock", "hunter", "mage")[i]
            elif roster == "no-healers" and role == "healer":
                role, job = "damage", "mage"
            elif roster == "trio-no-tank" and role == "tank":
                role = "damage"
            elif roster == "no-tanks" and role == "tank":
                role, job = "damage", "rogue"
            player = game.add_player_locked(bot=i > 0)
            player.bot_role = role
            game._equip_bot_locked(player, job)
            if i == 0:
                hero = player
        game._start_match_locked()
        if room:
            await game.debug_action("raid_survey", {"room": room})
        wipes, clears = 0, len(game.cleared)
        for tick in range(1, minutes * 600 + 1):
            now += .1
            await lead(game, hero, now, no_dodge)
            await game.tick()
            if len(game.cleared) > clears:
                clears = len(game.cleared)
                print(f"{tick/10:6.1f}s  {game.chamber.boss_name} defeated", flush=True)
            if game.match_state == "victory" or room in game.cleared:
                break
            if game.match_state == "defeat":
                wipes += 1
                print(f"{tick/10:6.1f}s  Wipe in {game.chamber.name}", flush=True)
                if wipes > retries:
                    break
                await game.handle_message(hero.id, {"type": "raid_retry"})
        won = game.match_state == "victory" or room in game.cleared
        progress = f"room {room}" if room else f"{clears}/10 encounters"
        movement = "ignoring warnings" if no_dodge else "dodging"
        print(f"{roster}, leader {movement}, seed {seed}, {progress}, {len(game.defeated)} sentries, "
              f"{wipes} wipe(s), {'cleared' if won else game.match_state}")
        for p in game.players.values():
            print(f"  {p.bot_role} {p.class_id}: {p.damage_dealt:.0f} dealt, {p.damage_taken:.0f} taken, "
                  f"{p.healing_done:.0f} healed, {p.deaths} death(s)")
        return won


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=43)
    parser.add_argument("--retries", type=int, default=5)
    parser.add_argument("--minutes", type=int, default=100)
    parser.add_argument("--roster", choices=["balanced", "no-healers", "no-tanks", "damage", "trio", "trio-no-tank"],
                        default="balanced")
    parser.add_argument("--no-dodge", action="store_true", help="Leader ignores warnings but keeps fighting")
    parser.add_argument("--room", type=int, choices=range(1, 11), help="Start near one encounter and stop after it")
    raise SystemExit(0 if asyncio.run(run(**vars(parser.parse_args()))) else 1)
