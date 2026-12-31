"""Offline Naxxramas playthrough. Run with python server/simulate_naxx.py.

One scripted Hunter handles navigation and pulls. The five companions, all
movement, targeting, damage, resurrections and gates use the game server.
"""
import argparse
import asyncio
import math
import random
from unittest.mock import patch

from app import bots
from app.naxx import NaxxGame

PASSAGES = {1: (38, 38), 4: (38, -38), 7: (-38, -38), 10: (-38, 38)}
PARTY = [("damage", "hunter"), ("tank", "warrior"), ("healer", "priest"),
         ("damage", "mage"), ("healer", "druid"), ("tank", "paladin")]


def steer(game, hero, target):
    walking = math.dist((hero.x, hero.z), target) > .5
    hero.direction = game._approach_direction(hero, *target) if walking else None
    hero.input = {"up": True} if walking else {}


async def lead(game, hero, now):
    if hero.dead:
        return
    room = game.wave["number"]
    if game.choosing:
        steer(game, hero, PASSAGES[room])
    elif game.stage == "gate":
        steer(game, hero, (0, 17) if game.ritual.locked else game.exit)
    elif any(e.alerted for e in game.enemies.values()):
        # The scripted hunter must also seek cover during Sapphiron's breath.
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
        elif boss := game._boss():
            # Shielded bosses and the riders are approached from the centre.
            steer(game, hero, (0, 0) if room in (8, 9, 13, 15) else (boss.x, boss.z))
        else:
            group = game.residents[room]
            steer(game, hero, game._local(group.position(group.members[0])))


async def run(seed, retries, minutes, roster):
    random.seed(seed)
    now = 10000.
    with patch("time.monotonic", lambda: now):
        game = NaxxGame()
        for i, (role, job) in enumerate(PARTY):
            if roster == "damage":
                role, job = "damage", ("hunter", "mage", "rogue", "warlock", "hunter", "mage")[i]
            elif roster == "no-healers" and role == "healer":
                role, job = "damage", "mage"
            elif roster == "no-tanks" and role == "tank":
                role, job = "damage", "rogue"
            player = game.add_player_locked(bot=i > 0)
            player.bot_role = role
            game._equip_bot_locked(player, job)
            if i == 0:
                hero = player
        game._start_match_locked()
        wipes = clears = 0
        for tick in range(1, minutes * 600 + 1):
            now += .1
            await lead(game, hero, now)
            await game.tick()
            if len(game.cleared) > clears:
                clears = len(game.cleared)
                print(f"{tick/10:6.1f}s  {game.chamber.boss_name} defeated ({clears}/15)", flush=True)
            if game.match_state == "victory":
                break
            if game.match_state == "defeat":
                wipes += 1
                print(f"{tick/10:6.1f}s  Wipe in {game.chamber.name}", flush=True)
                if wipes > retries:
                    break
                await game.handle_message(hero.id, {"type": "raid_retry"})
        print(f"{roster}, seed {seed}, {clears}/15 encounters, {len(game.defeated)} sentries, "
              f"{wipes} wipes, {game.match_state}")
        return game.match_state == "victory"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=43)
    parser.add_argument("--retries", type=int, default=5)
    parser.add_argument("--minutes", type=int, default=100)
    parser.add_argument("--roster", choices=["balanced", "no-healers", "no-tanks", "damage"], default="balanced")
    raise SystemExit(0 if asyncio.run(run(**vars(parser.parse_args()))) else 1)
