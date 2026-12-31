import asyncio
import itertools
import math
import time

import pytest

from app import motion, suncrest
from app import suncrest_nav as nav
from app.pvp_game import PvPGame


def send(game, player, action, **data):
    asyncio.run(game.handle_message(player.id, {"type": action, **data}))


def lobby():
    game = PvPGame()
    a, b = game.add_player_locked(), game.add_player_locked()
    send(game, a, "select_mode", mode="battleground")
    send(game, a, "select_arena", arena="suncrest")
    for p, side in ((a, "blue"), (b, "red")):
        send(game, p, "select_team", team=side)
        send(game, p, "select_class", classId="mage")
        send(game, p, "quick_build")
    return game, a, b


@pytest.fixture
def match():
    game, a, b = lobby()
    for p in (a, b):
        send(game, p, "ready", ready=True)
    game._start_match_locked()
    game.gates_open_at = time.monotonic()
    return game, a, b


def place(player, point):
    player.x, player.y, player.z = point.x, point.y, point.z


def start(game, player, base, now):
    place(player, base)
    game.bg.interact(game, player, base.id, now)
    assert player.casting["abilityId"] == suncrest.CAPTURE
    assert player.casting["duration"] == 10


def test_lobby_selection_and_fifteen_per_side():
    game, blue, red = lobby()
    assert blue.move_speed == 7
    send(game, blue, "select_arena", arena="emberfall")
    send(game, blue, "quick_fill", size=15)
    assert blue.move_speed == 5 and len(game.players) == 2
    send(game, blue, "select_arena", arena="suncrest")
    for size in (5, 10, 15):
        send(game, blue, "quick_fill", size=size)
        assert len(game.players) == 2*size
    send(game, blue, "add_training_bot", side="ally")
    assert game.max_team_size == 15 and len(game.players) == 30
    send(game, blue, "ready", ready=True)
    send(game, red, "select_arena", arena="emberfall")
    send(game, red, "ready", ready=True)
    game._start_match_locked()
    assert game.selected_arena == "suncrest"
    snapshot = game._snapshot_locked(blue.id)
    assert snapshot["arena"]["bounds"] == suncrest.BOUNDS
    assert not snapshot["battleground"]["flags"]
    assert snapshot["battleground"]["scores"] == dict(blue=0, red=0)
    assert all(not b["owner"] and not b["attacker"] for b in snapshot["battleground"]["bases"])
    for p in game.players.values():
        assert nav.inside(p.x, p.z)
        assert p.move_speed == 7 and p.y == 37


def test_gates_range_and_authoritative_timing(match):
    game, blue, red = match
    bg, t = game.bg, game.gates_open_at
    base = bg.bases["forge"]
    send(game, blue, "interact_flag", team=base.id)  # too far
    place(blue, base)
    bg.interact(game, blue, base.id, t-1)
    send(game, blue, "interact_flag", team=[])
    assert not blue.casting
    blue.stats["castSpeed"] = 1.5
    blue.mount_health = 10
    start(game, blue, base, t)
    assert not blue.mounted
    bg.tick(game, t+9.99)
    assert blue.casting and not base.attacker
    bg.tick(game, t+10)
    assert not blue.casting and base.attacker == "blue" and not base.owner
    bg.tick(game, t+69.99)
    assert bg.scores["blue"] == 0 and not base.owner
    bg.tick(game, t+70)
    assert base.owner == "blue" and not base.attacker
    bg.interact(game, blue, base.id, t+71)
    assert not blue.casting
    bg.tick(game, t+81.99)
    assert bg.scores["blue"] == 0
    bg.tick(game, t+82)
    game._check_winner_locked()
    assert bg.scores["blue"] == 10 and game.match_state == "running"
    game._eliminate_locked(red, blue)
    assert bg.scores["blue"] == 10 and blue.flag_captures == 1


@pytest.mark.parametrize("interrupt", ["walk", "jump", "teleport", "stun", "damage", "disconnect", "death"])
def test_opening_interrupts_and_periodic_damage(match, interrupt):
    game, blue, red = match
    bg, t = game.bg, game.gates_open_at
    base = bg.bases["stables"]
    start(game, blue, base, t)
    game._damage_locked(red, blue, 5, "magic", "priest_shadow_word_pain", periodic=True)
    assert blue.casting
    if interrupt == "walk":
        send(game, blue, "input", movement={"right": True})
    elif interrupt == "jump":
        send(game, blue, "jump")
    elif interrupt == "teleport":
        blue.x += 1
    elif interrupt == "stun":
        game._stun_locked(red, blue, "rogue_kidney_shot", 1)
    elif interrupt == "damage":
        game._damage_locked(red, blue, 5, "magic", "mage_fireball")
    elif interrupt == "disconnect":
        asyncio.run(game.remove_player(blue.id))
    elif interrupt == "death":
        game._eliminate_locked(blue, red)
    bg.tick(game, t+11)
    assert not blue.casting and not base.attacker and not blue.flag_captures


def test_neutral_counter_restarts_the_minute(match):
    game, blue, red = match
    bg, t = game.bg, game.gates_open_at
    base = bg.bases["mine"]
    start(game, blue, base, t)
    bg.tick(game, t+10)
    start(game, red, base, t+20)
    bg.tick(game, t+70)
    assert base.attacker == "red" and not base.owner and base.deadline == t+90
    bg.tick(game, t+90)
    assert base.owner == "red" and not base.attacker
    assert red.flag_captures == 1 and not red.flag_returns


@pytest.mark.parametrize("finish", [139, 140, 141])
def test_defense_must_complete_before_the_deadline(match, finish):
    game, blue, red = match
    bg, t = game.bg, game.gates_open_at
    base = bg.bases["farm"]
    start(game, blue, base, t)
    bg.tick(game, t+70)
    start(game, red, base, t+70)
    bg.tick(game, t+80)
    assert base.attacker == "red" and base.owner == "blue"
    start(game, blue, base, t+finish-10)
    bg.tick(game, t+finish)
    assert bg.scores == dict(blue=0, red=0)
    stats = game._snapshot_locked(blue.id)["players"][blue.id]["statsSummary"]
    if finish < 140:
        assert base.owner == "blue" and not base.attacker
        assert stats["flagReturns"] == 1 and stats["flagCaptures"] == 1
    else:
        assert base.owner == "red" and base.attacker == "blue" and base.deadline == t+finish+60
        assert stats["flagReturns"] == 0 and stats["flagCaptures"] == 2


@pytest.mark.parametrize("count,period,points", [(1, 12, 10), (2, 9, 10), (3, 6, 10), (4, 3, 10), (5, 1, 30)])
def test_rates_and_score_cap(match, count, period, points):
    game, blue, _ = match
    bg, t = game.bg, game.gates_open_at
    for b in list(bg.bases.values())[:count]:
        b.attacker, b.deadline = "blue", t
    bg.tick(game, t+period-.01)
    assert bg.scores["blue"] == 0
    bg.tick(game, t+period)
    assert bg.scores["blue"] == points
    bg.tick(game, t+period*math.ceil(2000/points))
    assert bg.scores["blue"] == 2000 and not bg.scores["red"]
    game._check_winner_locked()
    assert game.match_state == "victory" and game.winner == "blue"


def test_twenty_minute_three_against_two_and_rematch(match):
    game, blue, red = match
    bg, t = game.bg, game.gates_open_at
    for i, b in enumerate(bg.bases.values()):
        b.attacker, b.deadline = "blue" if i < 3 else "red", t
    bg.tick(game, t+1200)
    assert bg.scores == dict(blue=2000, red=1330)
    game._check_winner_locked()
    for p in (blue, red):
        send(game, p, "rematch")
    game._start_match_locked()
    assert game.bg is not bg and isinstance(game.bg, suncrest.Battleground)
    assert not any(b.owner or b.attacker for b in game.bg.bases.values())
    assert game.bg.scores == dict(blue=0, red=0)


def test_wave_uses_an_owned_uncontested_grave_or_the_keep(match):
    game, blue, red = match
    bg, t = game.bg, game.gates_open_at
    base = bg.bases["mill"]
    place(blue, base)
    base.owner = "blue"
    game._eliminate_locked(blue, red)
    bg.tick(game, t+29.99)
    assert blue.dead
    bg.tick(game, t+30)
    assert not blue.dead and game._distance(blue, base.grave) == 0
    game._eliminate_locked(blue, red)
    start(game, red, base, t+31)
    bg.tick(game, t+60)
    assert base.attacker and not blue.dead and game._distance(blue, bg.starts["blue"]) == 0


def test_five_independent_three_minute_pickups(match):
    game, blue, _ = match
    bg, t = game.bg, game.gates_open_at
    assert len(bg.pickups) == 5
    for b, pickup in zip(bg.bases.values(), bg.pickups):
        assert all(nav.inside(p.x, p.z) for p in (b, b.grave, pickup))
    first = bg.pickups[0]
    place(blue, first)
    bg.tick(game, t)
    assert first.ready_at == t+180 and not any(p.ready_at for p in bg.pickups[1:])
    bg.tick(game, t+179.99)
    assert first.ready_at == t+180
    bg.tick(game, t+180)
    assert first.ready_at == t+360


def test_falling_into_deep_water_breaks_the_fall_and_dismounts(match):
    game, blue, _ = match
    blue.x, blue.y, blue.z = 11, nav.SWIM_FLOOR, 80
    blue.mount_health = 20
    start = game.gates_open_at
    motion.leave_ledge(blue, start, 14)
    assert blue.jump
    game._tick_player_locked(blue, blue.jump_until + .01, .05)
    assert not blue.jump and not blue.mounted
    assert blue.hp == blue.stats["maxHealth"] and not blue.damage_taken


def test_bridge_and_swimmer_are_separate_and_water_dismounts(match):
    game, blue, red = match
    t = game.gates_open_at
    blue.x, blue.y, blue.z = 0, 4, 108
    game.bg.toggle_mount(game, blue, t)
    game._tick_player_locked(blue, t+2, .05)
    assert blue.mounted and blue.move_speed == 14
    blue.input = {"down": True}
    for i in range(20):
        game._tick_player_locked(blue, t+2+i*.1, .1)
    assert blue.z == pytest.approx(80) and blue.y == 4 and blue.mounted
    red.x, red.y, red.z = blue.x, nav.SWIM_FLOOR, blue.z
    assert nav.blocks(blue, red)
    red.input = {"up": True}
    game._tick_player_locked(red, t+4, .1)
    assert red.z == pytest.approx(80+.7*suncrest.SWIM_FACTOR)
    blue.x = 11
    nav.resolve(blue, .5, 0, blue.z)
    assert blue.y == nav.SWIM_FLOOR and not blue.mounted
    blue.input = {}
    game.bg.toggle_mount(game, blue, t+5)
    assert not blue.casting


def test_building_blocks_travel_los_and_ground_spells(match):
    game, blue, red = match
    base = game.bg.bases["forge"]
    place(blue, base)
    red.x, red.y, red.z = 38, base.y, 0
    assert nav.blocks(blue, red) and not nav.inside(24, 0)
    blue.x = red.x
    nav.resolve(blue, .1, base.x, base.z)
    assert 13 < blue.x < 15
    blue.abilities, blue.ability_slots = ["mage_flamestrike"], {"mage_flamestrike": 1}
    game._cast_locked(blue, 1, {"x": 17, "z": 0})
    assert not game.ground_effects and not blue.cooldowns


def test_both_teams_can_route_to_all_bases_and_first_bot_rides_and_captures(match):
    game, blue, red = match
    bg, t = game.bg, game.gates_open_at
    for start_point, target in itertools.combinations([*bg.starts.values(), *bg.bases.values()], 2):
        assert nav._path(nav._nearest(start_point), nav._nearest(target))
    blue.is_bot = red.is_bot = True
    for i in range(600):
        now = t+i*.05
        for p in (blue, red):
            game._tick_player_locked(p, now, .05)
        bg.tick(game, now)
        if i == 50:
            assert blue.mounted and red.mounted
        if blue.flag_captures and red.flag_captures:
            break
    assert 22 < now-t < 28
    assert bg.bases["stables"].attacker == "blue" and bg.bases["farm"].attacker == "red"


def test_full_team_reserves_human_seats_and_switching_moves_a_bot_back():
    game, blue, red = lobby()
    send(game, blue, "quick_fill", size=15)
    joiner = game.add_player_locked()
    send(game, joiner, "select_team", team="red")
    assert len(game.players) == 30 and joiner.team == "red"
    assert game._team_count_locked("red") == 2 and game._roster_size("red") == 15
    before = {p.id for p in game.players.values() if p.team == "blue" and p.is_bot}
    send(game, joiner, "select_team", team="blue")
    assert joiner.team == "blue" and not joiner.ready
    assert game._roster_size("blue") == game._roster_size("red") == 15
    swapped = [game.players[pid] for pid in before if game.players[pid].team == "red"]
    assert len(swapped) == 1 and swapped[0].bot_role == "balanced"
    for _ in range(13):
        person = game.add_player_locked()
        send(game, person, "select_team", team="blue")
        assert person.team == "blue"
    assert game._team_count_locked("blue") == 15
    send(game, red, "select_team", team="blue")
    assert red.team == "red" and len(game.players) == 30


def test_debug_clock_advances_real_objective_timers_to_victory(match):
    game, blue, red = match
    base = game.bg.bases["forge"]
    start(game, blue, base, game.gates_open_at)
    for seconds in (10, 60, 2400):
        asyncio.run(game.debug_action("advance_basin", {"seconds": seconds}))
        if seconds == 10:
            assert base.attacker == "blue" and not base.owner
        elif seconds == 60:
            assert not base.attacker and base.owner == "blue"
        else:
            assert game.match_state == "victory" and game.winner == "blue"


@pytest.mark.parametrize("team", ["blue", "red"])
def test_mounted_route_reaches_the_island_on_the_deck(match, team):
    game, blue, red = match
    p = blue if blue.team == team else red
    goal = game.bg.bases["forge"]
    p.mount_health = 10
    on_bridge = 0
    for _ in range(350):
        dx, dz = nav.direction(game.bg.routes, p, goal)
        if game._distance(p, goal) < 3:
            break
        step = p.move_speed * .1 / math.hypot(dx, dz)
        ox, oz = p.x, p.z
        p.x, p.z = ox + dx*step, oz + dz*step
        nav.resolve(p, .1, ox, oz)
        if nav.deck(p.x, p.z) is not None:
            assert p.y == 4
            on_bridge += 1
        assert p.mounted
    assert on_bridge >= 36 and game._distance(p, goal) < 3


@pytest.mark.parametrize("lane", [-5, 0, 5])
@pytest.mark.parametrize("direction", [-1, 1])
def test_ride_straight_from_forge_across_bridge_and_up_the_bank(match, lane, direction):
    game, rider, _ = match
    place(rider, game.bg.bases["forge"])
    rider.x = lane
    rider.mount_health = 10
    rider.input = {"up" if direction > 0 else "down": True}
    for i in range(110):
        game._tick_player_locked(rider, game.gates_open_at+i*.1, .1)
        assert rider.mounted and rider.z == pytest.approx((i+1)*1.4*direction)
    assert rider.y > 10


def test_all_charted_roads_are_rideable_in_both_directions(match):
    _, rider, _ = match
    for road in nav.layout()["roads"]:
        for path in (road, road[::-1]):
            rider.x, rider.z = path[0]
            rider.y = nav.surface(rider.x, rider.z, 4)
            rider.mount_health = 10
            for (x, z), (u, v) in itertools.pairwise(path):
                steps = math.ceil(math.hypot(u-x, v-z) / 1.4)
                for k in range(1, steps+1):
                    before = rider.x, rider.z
                    target = x+(u-x)*k/steps, z+(v-z)*k/steps
                    rider.x, rider.z = target
                    nav.resolve(rider, .1, *before)
                    assert (rider.x, rider.z) == pytest.approx(target)
                    assert rider.mounted


def test_cached_sight_matches_detailed_rays_across_the_basin():
    import random
    from app.battleground import Point

    def detailed(a, b):
        dx, dz, dy = b.x-a.x, b.z-a.z, b.y-a.y
        steps = math.ceil(max(abs(dx), abs(dz), abs(dy)) * 1.25)
        for k in range(1, steps):
            t = k/steps
            x, z, y = a.x+dx*t, a.z+dz*t, a.y+dy*t+1.35
            deck = nav.deck(x, z)
            if (nav.terrain(x, z) > y or nav.wall(x, z, y)
                    or deck is not None and deck-1 <= y <= deck):
                return True
        return False

    rng = random.Random(529)
    centers = [*nav.layout()["boxes"], *nav.layout()["bridges"], *nav.layout()["starts"].values()]
    for x, z, *_ in centers:
        for _ in range(5):
            pair = []
            for side in (-1, 1):
                u, v = x + side*rng.uniform(3, 35), z + rng.uniform(-20, 20)
                pair.append(Point(u, nav.surface(u, v, rng.choice((-1, 4))), v))
            a, b = pair
            assert nav.blocks(a, b) == nav.blocks(b, a) == detailed(a, b)
