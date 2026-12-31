"""Both modes receive the same directional packets from keyboards and touch sticks."""

import math
import time

import pytest

from app import motion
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
async def test_right_turn_while_stationary_changes_facing_without_moving(kind):
    game, actor, _ = encounter(kind)
    for look in ({"x": -1, "z": 0}, {"x": 0, "z": float("inf")}, {"x": 1.01, "z": 0}):
        await game.handle_message(actor.id, {"type": "input", "movement": {}, "look": look})
        assert step(game, actor, time.monotonic()) == (0, 0)
        assert actor.facing == pytest.approx(-math.pi / 2)


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_moving_look_and_last_pointer_sample_aim_the_cone(kind):
    game, mage, target = encounter(kind, "mage_cone_of_cold")
    await game.handle_message(mage.id, {"type": "input", "movement": {"up": True},
                                       "direction": {"x": 0, "z": 1}, "look": {"x": -1, "z": 0}})
    dx, dz = step(game, mage, time.monotonic())
    assert dx == 0 and dz > 0
    assert mage.facing == pytest.approx(-math.pi/2)
    hp = target.hp
    await game.handle_message(mage.id, {"type": "cast_ability", "abilitySlot": 1, "look": {"x": 1, "z": 0}})
    assert target.hp < hp
    cast = next(e for e in game.events if e["type"] == "cast_complete")
    assert cast["facing"] == pytest.approx(math.pi/2)


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_jump_keeps_takeoff_velocity_and_does_not_restart_in_air(kind):
    game, actor, _ = encounter(kind)
    await move(game, actor, ["up"])
    await game.handle_message(actor.id, {"type":"jump"})
    land = actor.jump_until
    assert .56 < land - actor.jump.start < .60
    await move(game, actor, [])
    for i in range(1, 12):
        dx, dz = step(game, actor, actor.jump.start + .05*i)
        assert dx == 0 and dz == pytest.approx(actor.stats["moveSpeed"] * .05)
    await game.handle_message(actor.id, {"type":"jump"})
    assert actor.jump_until == land
    assert step(game, actor, land+.01) == (0.,0.)
    assert not actor.jump


async def test_jump_off_blade_gorge_bridge_keeps_momentum_until_floor_contact():
    game, actor, _ = encounter(PvPGame)
    actor.x, actor.y, actor.z = 0, 5, 3.9
    await move(game, actor, ["up"])
    await game.handle_message(actor.id, {"type": "jump"})
    start = actor.jump.start
    await move(game, actor, [])
    for frame in range(1, 19):
        step(game, actor, start + .05 * frame)
    assert actor.y == 0 and actor.z > 8
    state = game._player_dict_locked(actor, start + .9)
    assert state["jumping"] and state["jumpBase"] == 5
    assert .98 < actor.jump_until - start < 1.01
    for frame in range(19, 23):
        step(game, actor, start + .05 * frame)
    assert not actor.jump and actor.y == 0
    assert actor.hp == actor.stats["maxHealth"]


@pytest.mark.parametrize("kind", [Game, PvPGame])
@pytest.mark.parametrize("height, fraction", [(6, 0), (8, .09), (14, .36), (40, 1.53)])
async def test_fall_damage_has_a_three_body_safe_zone(kind, height, fraction):
    game, actor, _ = encounter(kind)
    actor.jump = motion.Jump(100, height, (0., 0.), 0.)
    actor.jump_until = actor.jump.landing(0)
    full = actor.hp
    step(game, actor, actor.jump_until - .01)
    assert actor.hp == full and actor.jump
    step(game, actor, actor.jump_until + .01)
    fraction = min(1, fraction / (1 + actor.stats["armor"] / 100))
    assert actor.hp == pytest.approx(full * (1-fraction))
    assert actor.dead == (fraction == 1)
    assert actor.damage_taken == pytest.approx(full * fraction)
    assert not actor.jump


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
@pytest.mark.parametrize("spell", ["shaman_chain_lightning", "hunter_power_shot", "mage_fireball", "mage_arcane_missiles"])
async def test_running_prevents_timed_cast_without_spending_resources(kind, spell):
    game, actor, target = encounter(kind, spell)
    hp, resource = target.hp, actor.resource
    await move(game, actor, ["up"], {"x": 1, "z": 0})
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    assert not actor.casting and actor.resource == resource and target.hp == hp
    assert game.events[-1]["type"] == "cast_rejected" and game.events[-1]["status"] == "moving"
    assert step(game, actor, time.monotonic()) == pytest.approx((actor.stats["moveSpeed"] * .05, 0))
    await move(game, actor, [])
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    assert actor.casting


@pytest.mark.parametrize("kind", [Game, PvPGame])
@pytest.mark.parametrize("spell", ["mage_fireball", "mage_arcane_missiles", "hunter_power_shot", "priest_mind_flay"])
@pytest.mark.parametrize("interrupt", [False, True])
async def test_cast_pauses_swing_until_completion_or_interrupt(kind, spell, interrupt, monkeypatch):
    from app.casting import swing_state

    game, actor, target = encounter(kind, spell)
    actor.stats["autoAttackRange"] = 10
    target.hp = 5000
    now = time.monotonic()
    monkeypatch.setattr(time, "monotonic", lambda: now)
    actor.auto_attack_at = now + .25
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    end = actor.casting["endAt"]
    now += .4
    step(game, actor, now)
    assert actor.casting and swing_state(actor, now)["remaining"] == .25
    if interrupt:
        await game.handle_message(actor.id, {"type": "jump"})
    else:
        now = end
        step(game, actor, now)
    assert not actor.casting and swing_state(actor, now)["remaining"] == .25
    step(game, actor, now + .23)
    assert not any(e["type"] == "auto_attack" for e in game.events)
    step(game, actor, now + .26)
    assert sum(e["type"] == "auto_attack" for e in game.events) == 1


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_jump_interrupts_chain_lightning(kind):
    game, actor, target = encounter(kind, "shaman_chain_lightning")
    assert game.abilities["shaman_chain_lightning"]["castTime"] == 1.5
    hp = target.hp
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    end = actor.casting["endAt"]
    await game.handle_message(actor.id, {"type": "jump"})
    assert not actor.casting and game.events[-1]["type"] == "cast_cancelled"
    step(game, actor, end)
    assert target.hp == hp


@pytest.mark.parametrize("kind", [Game, PvPGame])
@pytest.mark.parametrize("spell", ["shaman_chain_lightning", "hunter_power_shot", "mage_fireball", "mage_arcane_missiles"])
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
async def test_sprint_temporarily_increases_the_shared_running_speed(kind):
    game, actor, _ = encounter(kind, "rogue_sprint")
    await move(game, actor, ["up"])
    assert step(game, actor, time.monotonic()) == pytest.approx((0, 5 * .05))
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    now = time.monotonic()
    assert step(game, actor, now) == pytest.approx((0, 5 * 1.75 * .05))
    assert step(game, actor, now + 4.1) == pytest.approx((0, 5 * .05))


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
async def test_cast_still_checks_range_and_sight_at_impact(kind, reason):
    game, actor, target = encounter(kind)
    hp = target.hp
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


async def test_pvp_slow_affects_movement_and_stun_interrupts_channel():
    game, actor, target = encounter(PvPGame, "mage_arcane_missiles")
    now = time.monotonic()
    actor.slow_until, actor.slow_percent = now + 5, .5
    await move(game, actor, ["up"])
    assert step(game, actor, now) == pytest.approx((0, .5 * actor.stats["moveSpeed"] * .05))
    await move(game, actor, [])
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1})
    assert actor.casting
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
    assert actor.casting
    target.x = -12
    dx, dz = step(game, actor, time.monotonic())
    assert dx > 0 and dz == 0 and not actor.casting


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_explicit_clear_removes_both_targets_and_stops_auto_attacks(kind):
    game, actor, target = encounter(kind, "warrior_strike")
    target.x, target.z = actor.x + 1, actor.z
    actor.auto_attack_at = 0
    hp = target.hp
    await game.handle_message(actor.id, {"type": "clear_target"})
    step(game, actor, time.monotonic())
    assert actor.target_id is None and target.hp == hp
    await game.handle_message(actor.id, {"type": "select_target", "targetId": actor.id})
    assert actor.ally_target_id == actor.id
    await game.handle_message(actor.id, {"type": "clear_target"})
    assert actor.ally_target_id is actor.target_id is None
    await game.handle_message(actor.id, {"type": "select_target", "targetId": target.id})
    assert actor.target_id == target.id

@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_cinnamon_rolls_queue_ten_ticks_each(kind):
    game, mage, enemy = encounter(kind, "mage_conjure_food")
    await game.handle_message(mage.id, {"type": "cast_ability", "abilitySlot": 1})
    assert mage.casting["endAt"] - time.monotonic() > 4.9
    assert not game.ground_effects
    step(game, mage, mage.casting["endAt"] + .01)
    assert mage.cooldowns["mage_conjure_food"] - time.monotonic() > 89
    first, second = game.ground_effects
    now = time.monotonic()
    enemy.x, enemy.z = first["x"], first["z"]
    enemy.hp = 1
    game._tick_ground_effects_locked(now)
    assert len(game.ground_effects) == 2
    mage.hp, mage.resource = 1, 0
    for roll in (first, second):
        mage.x, mage.z = roll["x"], roll["z"]
        game._tick_ground_effects_locked(now)
    pickups = [e for e in game.events if e["type"] == "pickup"]
    assert [e["targetId"] for e in pickups] == [mage.id, mage.id]
    assert not game.ground_effects and mage.hp == 1 and mage.resource == 0
    tick = game._tick_hots_locked if kind is Game else game._tick_periodics_locked
    for i in [1, 5, 10, 11, 20, 21]:
        tick(mage, now + i + .01)
        fraction = min(i, 20) * .035
        assert mage.hp == pytest.approx(1 + fraction * mage.stats["maxHealth"])
        assert mage.resource == pytest.approx(fraction * mage.stats["maxResource"])
    assert not mage.hots


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_rolls_skip_full_allies_cap_health_and_leave_rage_unchanged(kind):
    game, mage, _ = encounter(kind, "mage_conjure_food")
    await game.handle_message(mage.id, {"type": "cast_ability", "abilitySlot": 1})
    step(game, mage, mage.casting["endAt"] + .01)
    first, second = game.ground_effects
    ally = game.add_player_locked()
    ally.spectator = False
    if kind is PvPGame:
        ally.team = mage.team
    ally.class_id = "warrior"
    ally.stats = dict(game.classes["warrior"]["baseStats"])
    ally.hp, ally.resource = ally.stats["maxHealth"], 5
    ally.x, ally.z = first["x"], first["z"]
    now = time.monotonic()
    game._tick_ground_effects_locked(now)
    assert len(game.ground_effects) == 2
    ally.hp -= 1
    game._tick_ground_effects_locked(now)
    assert game.ground_effects == [second]
    tick = game._tick_hots_locked if kind is Game else game._tick_periodics_locked
    tick(ally, now + 11)
    assert ally.hp == ally.stats["maxHealth"] and ally.resource == 5
    assert mage.healing_done == 1
    game._tick_ground_effects_locked(now + 46)
    assert not game.ground_effects


@pytest.mark.parametrize("kind", [Game, PvPGame])
@pytest.mark.parametrize("spell", ["mage_fireball", "mage_frostbolt"])
async def test_mage_bolts_only_use_the_global_cooldown(kind, spell):
    game, mage, target = encounter(kind, spell)
    await game.handle_message(mage.id, {"type": "cast_ability", "abilitySlot": 1})
    assert mage.casting and mage.global_cooldown_until > time.monotonic()
    step(game, mage, mage.casting["endAt"] + .01)
    assert not mage.casting and mage.cooldowns.get(spell, 0) <= time.monotonic()
    mage.global_cooldown_until = 0
    await game.handle_message(mage.id, {"type": "cast_ability", "abilitySlot": 1})
    assert mage.casting and mage.casting["abilityId"] == spell
