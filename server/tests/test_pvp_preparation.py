from types import SimpleNamespace

import pytest

from app import pvp_game


@pytest.fixture
def arena(monkeypatch):
    clock = SimpleNamespace(now=100.)
    monkeypatch.setattr(pvp_game, "time", SimpleNamespace(monotonic=lambda: clock.now))
    game = pvp_game.PvPGame()
    game._choose_arena_locked("skyreach")
    caster, enemy = game.add_player_locked(), game.add_player_locked()
    for fighter, hero, team in [(caster, "warlock", "blue"), (enemy, "mage", "red")]:
        fighter.team, fighter.class_id, fighter.ready = team, hero, True
        game._equip_kit_locked(fighter)
    game._start_match_locked()
    # Simulate two close neighbours as in a full free-for-all.
    caster.x, enemy.x = -1, 1
    caster.target_id = enemy.id
    return game, caster, enemy, clock


@pytest.mark.asyncio
async def test_eight_seconds_of_preparation_before_gate_lift(arena):
    game, caster, _, clock = arena
    for remaining in range(8, 0, -1):
        state = game._snapshot_locked(caster.id)
        assert state["preparation"] == remaining and state["elapsed"] == 0
        await game.handle_message(caster.id, {"type": "input", "movement": {"right": True}})
        assert not caster.input
        clock.now += 1
    assert game._snapshot_locked(caster.id)["preparation"] == 0
    await game.handle_message(caster.id, {"type": "input", "movement": {"right": True}})
    assert caster.input["right"]


@pytest.mark.parametrize("spend", [False, True])
def test_warrior_can_spend_temporary_rage_but_cannot_bank_it(arena, spend):
    game, warrior, enemy, clock = arena
    game._restart_lobby_locked()
    warrior.class_id = "warrior"
    game._equip_kit_locked(warrior)
    warrior.ready = enemy.ready = True
    game._start_match_locked()
    assert warrior.resource == 0
    assert game._player_dict_locked(warrior, clock.now)["resource"] == 25
    slot = warrior.ability_slots["warrior_shield_wall"]
    if spend:
        game._cast_locked(warrior, slot, None)
        assert warrior.shield > 0 and warrior.preparation_rage < 25
    clock.now = game.gates_open_at
    assert game._player_dict_locked(warrior, clock.now)["resource"] == 0
    if not spend:
        game._cast_locked(warrior, slot, None)
        assert not warrior.shield and not warrior.cooldowns


@pytest.mark.asyncio
async def test_summon_in_cage_survives_movement_input_and_waits_for_gate(arena):
    game, caster, enemy, clock = arena
    swing = caster.auto_attack_at
    await game.handle_message(caster.id, {"type": "cast_ability", "abilitySlot": caster.ability_slots["warlock_summon_imp"]})
    await game.handle_message(caster.id, {"type": "input", "movement": {"right": True}})
    await game.handle_message(caster.id, {"type": "jump"})
    assert caster.casting and not caster.jump_until and not caster.input
    clock.now = caster.casting["endAt"]
    await game.tick()
    assert caster.bond.pet == "imp" and caster.resource < caster.stats["maxResource"]
    assert caster.auto_attack_at == swing and caster.cooldowns["warlock_summon_imp"] > clock.now
    clock.now = game.gates_open_at - .01
    await game.tick()
    assert caster.x == -1 and enemy.hp == enemy.stats["maxHealth"]
    assert game._snapshot_locked(caster.id)["preparation"] > 0
    clock.now = game.gates_open_at
    await game.handle_message(caster.id, {"type": "input", "movement": {"right": True}})
    await game.tick()
    assert caster.x > -1 and enemy.hp < enemy.stats["maxHealth"]


@pytest.mark.parametrize("spell", [
    "mage_blink", "hunter_disengage", "rogue_backstep", "warrior_charge", "warrior_heroic_leap",
    "warrior_intervene", "priest_leap_of_faith", "druid_wild_charge", "deathknight_death_grip",
    "warlock_siphon_life", "mage_arcane_missiles", "priest_mind_flay",
])
def test_no_mobility_or_hostile_channels_before_the_gate(arena, spell):
    game, caster, enemy, clock = arena
    clock.now = game.gates_open_at - .1
    caster.ability_slots = {spell: 1}
    game._cast_locked(caster, 1, {"x": 1, "z": 1})
    assert not caster.charge and not caster.casting and not caster.cooldowns
    assert caster.x == -1 and enemy.x == 1
    assert game.events[-1]["type"] == "cast_rejected"


def test_ground_spell_can_be_placed_but_only_damages_when_gate_opens(arena):
    game, caster, enemy, clock = arena
    clock.now = game.gates_open_at - 3
    caster.ability_slots = {"hunter_arrow_barrage": 1}
    game._cast_locked(caster, 1, {"x": 1, "z": 0})
    assert game.ground_effects and caster.cooldowns
    game._tick_ground_effects_locked(clock.now)
    assert enemy.hp == enemy.stats["maxHealth"]
    clock.now = game.gates_open_at
    game._tick_ground_effects_locked(clock.now)
    assert enemy.hp < enemy.stats["maxHealth"]


@pytest.mark.parametrize("lead", [5, 1])
def test_auto_haste_only_accelerates_swings_after_the_gate(arena, lead):
    game, caster, _, clock = arena
    clock.now = game.gates_open_at - lead
    old_swing = caster.auto_attack_at
    caster.ability_slots = {"hunter_adrenaline": 1}
    game._cast_locked(caster, 1, None)
    assert caster.auto_attack_at > game.gates_open_at
    if lead == 5:
        assert caster.auto_attack_at == old_swing
    else:
        assert caster.auto_attack_at < old_swing


def test_direct_windup_must_finish_after_the_gate(arena):
    game, caster, enemy, clock = arena
    caster.ability_slots = {"warlock_shadow_bolt": 1}
    game._cast_locked(caster, 1, None)
    assert not caster.casting and game.events[-1]["status"] == "early_attack"
    clock.now = game.gates_open_at - 1
    game._cast_locked(caster, 1, None)
    assert caster.casting and enemy.hp == enemy.stats["maxHealth"]
    clock.now = caster.casting["endAt"]
    game._tick_player_locked(caster, clock.now, .05)
    assert enemy.hp < enemy.stats["maxHealth"]


def test_self_area_spell_can_heal_but_cannot_hit_neighbours(arena):
    game, caster, enemy, _ = arena
    caster.hp -= 25
    caster.ability_slots = {"priest_holy_nova": 1}
    game._cast_locked(caster, 1, None)
    assert caster.hp > caster.stats["maxHealth"] - 25
    assert enemy.hp == enemy.stats["maxHealth"]
