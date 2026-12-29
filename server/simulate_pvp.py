"""Reproducible, offline round robin with the actual arena bots and PvP rules."""
import argparse
import itertools
import random
import statistics
from collections import Counter
from types import SimpleNamespace
from unittest.mock import patch

from app import pvp_game


def duel(game, blue, red, arena, seed, allies=()):
    random.seed(seed)
    game._reset_locked()
    game._choose_arena_locked(arena)
    left = game._add_bot_locked("blue", blue, blue, True)
    game._add_bot_locked("red", red, red, True)
    for hero in allies:
        for side in ("blue", "red"):
            game._add_bot_locked(side, hero, hero, True)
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
            game._tick_ground_effects_locked(now)
            game._check_winner_locked()
            if game.winner:
                break
    return {"blue": blue, "red": red}.get(game.winner), now - gates


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=3, help="Pairs of games per matchup and map, swapping sides")
    parser.add_argument("--size", type=int, choices=[1, 2, 3], default=1, help="Team size, with identical allies on both teams")
    parser.add_argument("--arenas", nargs="+", choices=pvp_game.ARENA_POOLS["teams"], default=pvp_game.ARENA_POOLS["teams"])
    args = parser.parse_args()
    if args.rounds < 1:
        parser.error("--rounds must be positive")
    game = pvp_game.PvPGame()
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
