"""In-memory checks that invalid messages cannot spoil other players' simulation."""

import json
import time

import pytest

from app.game import Game
from app.pvp_game import PvPGame


def participants(kind, class_id="hunter"):
    game = kind()
    first, second = game.add_player_locked(), game.add_player_locked()
    for player in (first, second):
        player.class_id = class_id
        player.stats = dict(game.classes[class_id]["baseStats"])
        player.hp = player.stats["maxHealth"]
        player.resource = player.stats["maxResource"]
        player.abilities = list(game.classes[class_id]["startingAbilities"])
        player.ability_slots = {player.abilities[0]: 1}
    if kind is PvPGame:
        first.team, second.team = "blue", "red"
        first.x, second.x = -20, 20
    game.match_state = "running"
    return game, first, second


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_bad_movement_cannot_interrupt_the_other_player_or_poison_a_tick(kind):
    game, actor, other = participants(kind)
    await game.handle_message(other.id, {"type": "input", "movement": {"up": True}})
    for movement in (None, [], 1, "left", {"right": "false", "down": [1], "extra": True}):
        await game.handle_message(actor.id, {"type": "input", "movement": movement})
        game._last_tick = time.monotonic() - .05
        await game.tick()
        assert not any(actor.input.values())
    assert other.z > .5 and actor.z == 0
    await game.handle_message(actor.id, {"type": "input", "movement": {"up": True, "unused": 7}})
    assert actor.input == {"up": True, "down": False, "left": False, "right": False}


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_invalid_ground_targets_do_not_consume_resources_or_enter_snapshots(kind):
    game, actor, other = participants(kind)
    actor.abilities = ["hunter_arrow_barrage"]
    actor.ability_slots = {actor.abilities[0]: 1}
    before = actor.resource
    for invalid in (float("nan"), float("inf"), "NaN", 10 ** 500, True, None, []):
        await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1,
                                             "groundPosition": {"x": actor.x, "z": invalid}})
        assert actor.resource == before and not actor.cooldowns
        assert not game.events and not game.ground_effects
        json.dumps(await game.snapshot(other.id), allow_nan=False)
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1,
                                        "groundPosition": {"x": actor.x, "z": 1.5}})
    assert actor.resource < before and game.ground_effects[0]["z"] == 1.5


@pytest.mark.asyncio
async def test_pvp_self_targeted_traps_ignore_client_coordinates():
    game, actor, _ = participants(PvPGame)
    actor.abilities = ["hunter_snare_trap"]
    actor.ability_slots = {actor.abilities[0]: 1}
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1,
                                        "groundPosition": {"x": 20, "z": float("nan")}})
    trap, = game.ground_effects
    assert (trap["x"], trap["z"]) == (actor.x, actor.z)


@pytest.mark.asyncio
async def test_healer_cannot_target_spectators_and_rechecks_at_cast_completion():
    game, healer, ally = participants(Game, "priest")
    spectator = game.add_player_locked()
    assert spectator.spectator and not spectator.stats
    for invalid in (spectator.id, [], {}):
        await game.handle_message(healer.id, {"type": "select_target", "targetId": invalid})
        assert healer.ally_target_id is None
    ally.hp = 1
    await game.handle_message(healer.id, {"type": "select_target", "targetId": ally.id})
    await game.handle_message(healer.id, {"type": "cast_ability", "abilitySlot": 1})
    assert healer.casting
    ally.disconnected_at = time.monotonic()
    game._tick_players_locked(healer.casting["endAt"], .05)
    assert ally.hp == 1 and healer.resource == healer.stats["maxResource"]


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,mode,x,z,reason", [
    (Game, None, 2, 0, "sight"),
    (Game, None, 19, 0, "range"),
    (Game, None, 29, 0, "bounds"),
    (PvPGame, "teams", 10, 0, "sight"),
    (PvPGame, "teams", 19, 0, "range"),
    (PvPGame, "teams", 0, 17.5, "bounds"),
    (PvPGame, "ffa", 0, 11, "sight"),
    (PvPGame, "ffa", 0, 21.1, "bounds"),
])
async def test_ground_cast_reports_the_reason_only_to_the_caster_then_can_be_corrected(kind, mode, x, z, reason):
    game, actor, other = participants(kind)
    if mode:
        game.mode = mode
        game.selected_arena = "tidevault" if mode == "ffa" else "blade_ridge"
    else:
        game.map_objects = [{"type": "tree", "x": 1, "z": 0, "radius": .4, "blocksSight": True}]
        assert (await game.snapshot(actor.id))["arenaRadius"] == game.constants["arenaRadius"]
    actor.abilities = ["hunter_arrow_barrage"]
    actor.ability_slots = {actor.abilities[0]: 1}
    actor.x = actor.z = 0
    before = actor.resource
    spell = {"type": "cast_ability", "abilitySlot": 1}
    await game.handle_message(actor.id, {**spell, "groundPosition": {"x": x, "z": z}})
    assert actor.resource == before and not actor.cooldowns and not game.ground_effects
    event, = (await game.snapshot(actor.id, include_static=False))["events"]
    assert event["type"] == "cast_rejected" and event["status"] == reason
    assert event["abilityId"] == actor.abilities[0] and event["sourceId"] == actor.id
    assert not (await game.snapshot(other.id))["events"]
    await game.handle_message(actor.id, {**spell, "groundPosition": {"x": 0, "z": 2}})
    assert actor.resource < before and actor.cooldowns and game.ground_effects


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_ground_cast_just_after_cooldown_starts_shows_why_it_failed(kind):
    game, actor, _ = participants(kind)
    actor.abilities = ["hunter_arrow_barrage"]
    actor.ability_slots = {actor.abilities[0]: 1}
    actor.global_cooldown_until = time.monotonic() + 1
    await game.handle_message(actor.id, {"type": "cast_ability", "abilitySlot": 1,
                                         "groundPosition": {"x": actor.x, "z": actor.z}})
    event, = (await game.snapshot(actor.id))["events"]
    assert event["status"] == "cooldown" and not game.ground_effects
