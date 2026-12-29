"""Druid form attacks use temporary action slots in both combat modes."""
import time

import pytest

from app.game import Game
from app.pvp_game import PvPGame


MOON = "druid_moonfire"
BEAR, CAT = "druid_bear_form", "druid_cat_form"
BASH, MAIM = "druid_bear_bash", "druid_maim"


@pytest.fixture(params=[Game, PvPGame], ids=["pve", "pvp"])
def combat(request, monkeypatch):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game = request.param()
    druid = game.add_player_locked()
    druid.class_id = "druid"
    if isinstance(game, PvPGame):
        druid.team = "blue"
        for key in (MOON, BEAR, CAT):
            game._toggle_build_locked(druid, "spell:" + key)
        game.match_state, game.selected_arena = "running", "skyreach"
        druid.hp = druid.stats["maxHealth"]
        druid.resource = druid.stats["maxResource"]
        cast_slot = game._cast_locked
    else:
        game._start_match_locked()
        game.map_objects.clear()
        for key in (BEAR, CAT):
            druid.pending_upgrades = game._level_choices_locked(druid)
            game._choose_upgrade_locked(druid, "learn:" + key)
        cast_slot = game._cast_ability_locked
    druid.x = druid.z = 0

    def cast(slot):
        nonlocal now
        now = max(now, druid.global_cooldown_until)
        cast_slot(druid, slot, None)
        return game._snapshot_locked(druid.id)["players"][druid.id]

    return game, druid, cast


@pytest.mark.parametrize("form,skill", [(BEAR, BASH), (CAT, MAIM)])
def test_form_attack_replaces_moonfire_and_tracks_rebinding(combat, form, skill):
    game, druid, cast = combat
    original = druid.ability_slots.copy()
    shifted = cast(original[form])
    assert shifted["form"] == ("bear" if form == BEAR else "cat")
    assert shifted["abilities"] == [skill, BEAR, CAT]
    assert shifted["abilitySlots"] == {skill: original[MOON], BEAR: original[BEAR], CAT: original[CAT]}
    assert druid.ability_slots == original
    game._set_ability_slot_locked(druid, skill, 9)
    restored = cast(original[form])
    assert restored["form"] is None and restored["abilities"] == [MOON, BEAR, CAT]
    assert restored["abilitySlots"] == {**original, MOON: 9}


@pytest.mark.parametrize("form,skill,duration", [(BEAR, BASH, 1.5), (CAT, MAIM, 2)])
def test_form_stun_targets_and_cooldown_across_shifts(combat, form, skill, duration):
    game, druid, cast = combat
    foes = []
    for x in (2.2, -1, 3, 3.01):
        if isinstance(game, PvPGame):
            foe = game.add_player_locked()
            foe.team, foe.class_id, foe.spectator = "red", "warrior", False
            game._preview_stats_locked(foe)
            foe.hp, foe.x, foe.z = foe.stats["maxHealth"], x, 0
        else:
            foe = game.spawn_enemy_locked("brute", {"x": x, "z": 0})
        foes.append(foe)
    druid.target_id = foes[0].id
    game._set_ability_slot_locked(druid, MOON, 8)
    assert cast(druid.ability_slots[form])["abilitySlots"][skill] == 8
    hp = [foe.hp for foe in foes]
    cast(8)
    hits = 3 if form == BEAR else 1
    for i, foe in enumerate(foes):
        assert (foe.hp < hp[i]) == (i < hits)
        assert foe.stun_until == (time.monotonic() + duration if i < hits else 0)
    ready_at = druid.cooldowns[skill]
    other, other_skill = (CAT, MAIM) if form == BEAR else (BEAR, BASH)
    assert cast(druid.ability_slots[other])["abilitySlots"][other_skill] == 8
    assert cast(druid.ability_slots[form])["cooldowns"][skill] > 0
    hp = foes[0].hp
    cast(8)
    assert foes[0].hp == hp and druid.cooldowns[skill] == ready_at


def test_pvp_without_moonfire_uses_first_free_slot_temporarily(monkeypatch):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game = PvPGame()
    druid = game.add_player_locked()
    druid.team, druid.class_id = "blue", "druid"
    slots = {BEAR: 1, CAT: 3, "druid_maul": 4, "druid_rake": 5, "druid_starfall": 6, "druid_wild_growth": 7}
    build = ["spell:" + key for key in slots] + ["stat:armor"] * 4
    game._load_build_locked(druid, {"classId": "druid", "build": build, "abilitySlots": slots})
    game.match_state, game.selected_arena = "running", "skyreach"
    druid.resource = 100
    game._cast_locked(druid, 1, None)
    assert game._snapshot_locked(druid.id)["players"][druid.id]["abilitySlots"] == {**slots, BASH: 2}
    now = druid.global_cooldown_until
    game._cast_locked(druid, 2, None)
    assert BASH in druid.cooldowns and druid.build == build and druid.ability_slots == slots
    now = druid.global_cooldown_until
    game._cast_locked(druid, 1, None)
    assert game._snapshot_locked(druid.id)["players"][druid.id]["abilitySlots"] == slots


@pytest.mark.parametrize("skill", [BASH, MAIM])
def test_cannot_learn_or_load_a_standalone_form_attack(skill):
    game = Game()
    druid = game.add_player_locked()
    druid.class_id, druid.level = "druid", 60
    druid.pending_upgrades = game._level_choices_locked(druid)
    choices = {upgrade.get("abilityId") for upgrade in druid.pending_upgrades}
    assert {BEAR, CAT} <= choices and skill not in choices
    game._choose_upgrade_locked(druid, "learn:" + skill)
    assert skill not in druid.abilities
    arena = PvPGame()
    druid = arena.add_player_locked()
    druid.class_id = "druid"
    arena._toggle_build_locked(druid, "spell:" + skill)
    assert not druid.build
    arena._load_build_locked(druid, {"classId": "druid", "build": ["spell:" + skill], "abilitySlots": {skill: 1}})
    assert not druid.build and not druid.ability_slots
