"""Both modes receive the same directional packets from keyboards and touch sticks."""

import math
import time

import pytest

from app.game import Game
from app.pvp_game import PvPGame

pytestmark = pytest.mark.asyncio


def encounter(kind, ability="hunter_power_shot"):
    game = kind()
    actor = game.add_player_locked()
    actor.class_id = game.abilities[ability]["classId"]
    actor.abilities, actor.ability_slots = [ability], {ability: 1}
    actor.stats = dict(game.classes[actor.class_id]["baseStats"])
    actor.hp = actor.stats["maxHealth"]
    actor.resource = actor.stats["maxResource"]
    actor.auto_attack_at = time.monotonic() + 60
    if kind is PvPGame:
        target = game.add_player_locked()
        actor.team, target.team = "blue", "red"
        actor.x, target.x = -20, -16
        target.class_id = "warrior"
        target.stats = dict(game.classes["warrior"]["baseStats"])
        target.hp = target.stats["maxHealth"]
    else:
        target = game.spawn_enemy_locked("brute", {"x": 4, "z": 0})
    game.match_state = "running"
    actor.target_id = target.id
    return game, actor, target


def step(game, actor, now, dt=.05):
    x, z = actor.x, actor.z
    if isinstance(game, PvPGame):
        game._tick_player_locked(actor, now, dt)
    else:
        game._tick_players_locked(now, dt)
    return actor.x - x, actor.z - z


async def move(game, actor, keys, direction=None):
    msg = {"type": "input", "movement": {key: True for key in keys}}
    if direction is not None:
        msg["direction"] = direction
    await game.handle_message(actor.id, msg)


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_camera_heading_keeps_key_state_and_cannot_increase_speed(kind):
    game, actor, _ = encounter(kind)
    now = time.monotonic()
    stride = actor.stats["moveSpeed"] * .05
    await move(game, actor, ["up"], {"x": 1, "z": 0})
    assert actor.input == {"up": True, "down": False, "left": False, "right": False}
    assert step(game, actor, now) == pytest.approx((stride, 0))
    assert actor.facing == pytest.approx(math.pi / 2)
    await move(game, actor, ["up", "right"], {"x": -1, "z": -1})
    assert step(game, actor, now) == pytest.approx((-stride / math.sqrt(2),) * 2)
    # Switching back to a legacy packet must forget the prior camera rotation.
    await move(game, actor, ["up", "right"])
    assert step(game, actor, now) == pytest.approx((stride / math.sqrt(2),) * 2)
    for invalid in [True, float("inf"), float("nan"), 10 ** 600, 1.01, -2, "1", 0]:
        await move(game, actor, ["up"], {"x": invalid, "z": 0})
        assert step(game, actor, now) == pytest.approx((0, stride))
    for neutral in [[], ["up", "down"], ["left", "right"]]:
        await move(game, actor, neutral, {"x": 1, "z": 0})
        assert step(game, actor, now) == (0, 0)


@pytest.mark.parametrize("kind", [Game, PvPGame])
@pytest.mark.parametrize("spell", ["hunter_power_shot", "mage_fireball", "mage_arcane_missiles"])
async def test_continuous_movement_and_camera_changes_allow_cast_at_reduced_speed(kind, spell):
    game, actor, target = encounter(kind, spell)
    hp = target.hp
    stride = actor.stats["moveSpeed"] * .05
    await move(game, actor, ["up"])
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    cast = actor.casting
    assert cast and cast["duration"] == game.abilities[spell]["castTime"]
    start = cast["endAt"] - cast["duration"]
    for i in range(1, round(cast["duration"] * 20)):
        # Repeated packets and steering with the same held key must not interrupt.
        dx, dz = (1, 0) if i < 5 else (0, 1)
        await move(game, actor, ["up"], {"x": dx, "z": dz})
        assert actor.casting is cast
        assert step(game, actor, start + i * .05) == pytest.approx((.6 * stride * dx, .6 * stride * dz))
    if spell == "mage_arcane_missiles":
        assert target.hp < hp
    else:
        assert target.hp == hp
    step(game, actor, cast["endAt"])
    assert not actor.casting and target.hp < hp
    assert step(game, actor, cast["endAt"] + .05) == pytest.approx((0, stride))
    assert not any(e["type"] == "cast_cancelled" for e in game.events)


@pytest.mark.parametrize("kind", [Game, PvPGame])
@pytest.mark.parametrize("spell", ["hunter_power_shot", "mage_arcane_missiles"])
async def test_cast_started_at_rest_still_cancels_when_moving(kind, spell):
    game, actor, target = encounter(kind, spell)
    hp = target.hp
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    await move(game, actor, [], {"x": 1, "z": 0})
    assert actor.casting
    await move(game, actor, ["left"], {"x": 0, "z": 1})
    assert not actor.casting and target.hp == hp
    assert game.events[-1]["type"] == "cast_cancelled"


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_instant_never_slows_running_player(kind):
    game, actor, target = encounter(kind, "hunter_quick_shot")
    hp = target.hp
    await move(game, actor, ["up"])
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    assert not actor.casting and target.hp < hp
    assert step(game, actor, time.monotonic()) == pytest.approx((0, actor.stats["moveSpeed"] * .05))


@pytest.mark.parametrize("kind", [Game, PvPGame])
@pytest.mark.parametrize("reason", ["sight", "range"])
async def test_mobile_cast_still_checks_range_and_sight_at_impact(kind, reason):
    game, actor, target = encounter(kind)
    hp = target.hp
    await move(game, actor, ["up"])
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    assert actor.casting
    if reason == "range":
        target.x = actor.x + 22
    elif kind is PvPGame:
        target.x = -4  # Pillar at -8 separates target and caster.
    else:
        game.map_objects = [{"type": "tree", "x": 2, "z": 0, "radius": .8, "blocksSight": True}]
    step(game, actor, actor.casting["endAt"])
    assert not actor.casting and target.hp == hp
    assert game.events[-1]["type"] == "cast_rejected" and game.events[-1]["status"] == reason


async def test_pvp_slow_and_stun_still_affect_moving_channel():
    game, actor, target = encounter(PvPGame, "mage_arcane_missiles")
    now = time.monotonic()
    actor.slow_until, actor.slow_percent = now + 5, .5
    await move(game, actor, ["up"])
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    assert actor.casting
    assert step(game, actor, now) == pytest.approx((0, .6 * .5 * actor.stats["moveSpeed"] * .05))
    game._stun_locked(target, actor, "test_stun", 2)
    assert not actor.casting
    assert step(game, actor, now + .1) == (0, 0)


async def test_bot_uses_world_keys_and_stops_before_casting():
    game, actor, target = encounter(PvPGame)
    actor.is_bot = True
    actor.direction = (0, 1)
    actor.x, target.x = -23, -12
    dx, dz = step(game, actor, time.monotonic())
    assert dx > 0 and dz == 0 and not actor.casting
    target.x = -17
    assert step(game, actor, time.monotonic()) == (0, 0)
    assert actor.casting and not actor.casting["moving"]
    target.x = -12
    dx, dz = step(game, actor, time.monotonic())
    assert dx > 0 and dz == 0 and not actor.casting
