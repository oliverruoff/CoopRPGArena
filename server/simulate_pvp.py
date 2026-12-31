"""Reproducible, offline round robin with the actual arena bots and PvP rules."""
import argparse
import itertools
import random
import statistics
from collections import Counter
from types import SimpleNamespace
from unittest.mock import patch

from app import bot_roles, pvp_game


def duel(game, blue, red, arena, seed, allies=(), *, tank_team=None, totals=None):
    random.seed(seed)
    game._reset_locked()
    game._choose_arena_locked(arena)
    roles = {"blue": bot_roles.BALANCED, "red": bot_roles.BALANCED}
    if tank_team:
        roles = {side: "tank" if side == tank_team else "damage" for side in roles}
    left = game._add_bot_locked("blue", blue, blue, True, roles["blue"])
    right = game._add_bot_locked("red", red, red, True, roles["red"])
    for hero in allies:
        role = ("healer" if hero == "priest" else "damage") if tank_team else bot_roles.BALANCED
        for side in ("blue", "red"):
            game._add_bot_locked(side, hero, hero, True, role)
    # A real match needs at least one connected human to start.
    left.is_bot = False
    step = 1 / game.constants["serverTickRate"]
    now = 100.0
    with patch.object(pvp_game, "time", SimpleNamespace(monotonic=lambda: now)):
        game._start_match_locked()
        left.is_bot = True
        assert game.match_state == "running"
        gates = game.gates_open_at
        for i in range(int((90 + pvp_game.PREPARATION_SECONDS) / step)):
            now = 100 + i * step
            for fighter in game.players.values():
                game._tick_player_locked(fighter, now, step)
            if totals is not None and now >= gates:
                for fighter in (left, right):
                    if not fighter.dead:
                        totals[fighter.bot_role, "alive"] += step
            game._tick_ground_effects_locked(now)
            game._check_winner_locked()
            if game.winner:
                break
    if totals is not None:
        for fighter in (left, right):
            totals[fighter.bot_role, "damage"] += fighter.damage_dealt
        # A mirror match needs team IDs to distinguish two copies of the class.
        totals[roles.get(game.winner, "draw")] += 1
    return {"blue": blue, "red": red}.get(game.winner), now - gates


def tank_matchups(game, args):
    allies = ("mage", "priest")[:args.size - 1]
    print(f"{args.size}v{args.size} specialist builds, tank vs {args.tanks} damage opponents, paired side swaps")
    print("Tank          W    L    D    Tank/DD DPS    Tank/DD seconds alive")
    for hero in bot_roles.KITS["tank"]:
        opponents = [hero] if args.tanks == "mirror" else bot_roles.KITS["damage"]
        totals = Counter()
        for opponent, arena, i in itertools.product(opponents, args.arenas, range(args.rounds)):
            seed = f"{hero}-{opponent}-{arena}-{i}"
            for side, blue, red in (("blue", hero, opponent), ("red", opponent, hero)):
                duel(game, blue, red, arena, seed, allies, tank_team=side, totals=totals)
        matches = len(opponents) * len(args.arenas) * args.rounds * 2
        roles = ("tank", "damage")
        dps = [totals[r, "damage"] / totals[r, "alive"] for r in roles]
        alive = [totals[r, "alive"] / matches for r in roles]
        print(f"{hero:<12} {totals['tank']:3}  {totals['damage']:3}  {totals['draw']:3}    "
              f"{dps[0]:4.1f}/{dps[1]:4.1f}      {alive[0]:4.1f}/{alive[1]:4.1f}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=3, help="Pairs of games per matchup and map, swapping sides")
    parser.add_argument("--size", type=int, choices=[1, 2, 3], default=1, help="Team size, with identical allies on both teams")
    parser.add_argument("--arenas", nargs="+", choices=pvp_game.ARENA_POOLS["teams"], default=pvp_game.ARENA_POOLS["teams"])
    parser.add_argument("--tanks", choices=("mirror", "all"), nargs="?", const="mirror",
                        help="Compare tank specialists with their own or every damage class. "
                             "Both teams add a damage mage at size 2 and a healer priest at size 3.")
    args = parser.parse_args()
    if args.rounds < 1:
        parser.error("--rounds must be positive")
    game = pvp_game.PvPGame()
    if args.tanks:
        return tank_matchups(game, args)
    heroes = sorted(game.classes)
    scores = Counter()
    times = []
    draws = 0
    for a, b in itertools.combinations(heroes, 2):
        for arena in args.arenas:
            for i in range(args.rounds):
                bench = [h for h in heroes if h not in (a, b)]
                allies = random.Random(f"{a}:{b}:{arena}:{i}").sample(bench, args.size - 1)
                for blue, red in ((a, b), (b, a)):
                    winner, duration = duel(game, blue, red, arena, f"{blue}:{red}:{arena}:{i}", allies)
                    times.append(duration)
                    draws += winner is None
                    scores[a, b] += .5 if winner is None else winner == a
                    scores[b, a] += .5 if winner is None else winner == b
    print(f"{len(times)} {args.size}v{args.size} matches, {draws} draws at 90s or simultaneous deaths, median {statistics.median(times):.1f}s")
    print("Score per opponent (draw = 0.5)")
    print(" " * 12, *(f"{name[:4]:>5}" for name in heroes), "  Total")
    matches = args.rounds * 2 * len(args.arenas)
    for a in heroes:
        score = sum(scores[a, b] for b in heroes) / (matches * (len(heroes) - 1))
        print(f"{a:<12}", *(f"{scores[a, b] / matches:>5.0%}" if b != a else "    -" for b in heroes), f" {score:>6.1%}")


if __name__ == "__main__":
    main()
