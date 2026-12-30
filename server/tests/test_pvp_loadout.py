import pytest

from app.pvp_game import BUILD_POINTS, MAX_PVP_SPELLS, PvPGame


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", ["teams", "ffa", "battleground"])
async def test_speed_is_shared_across_classes_and_cannot_cost_build_points(mode):
    game = PvPGame()
    player = game.add_player_locked()
    await game.handle_message(player.id, {"type": "select_mode", "mode": mode})
    assert game.mode == mode
    assert all(a["stat"] != "moveSpeed" for a in (await game.snapshot(player.id))["attributes"].values())
    for hero in game.classes:
        await game.handle_message(player.id, {"type": "select_class", "classId": hero})
        await game.handle_message(player.id, {"type": "toggle_build", "choice": "stat:move_speed"})
        assert not player.build and player.stats["moveSpeed"] == 5
        await game.handle_message(player.id, {"type": "quick_build"})
        assert len(player.build) == BUILD_POINTS and player.stats["moveSpeed"] == 5
        assert "stat:move_speed" not in player.build


@pytest.mark.asyncio
async def test_manual_build_caps_spells_but_allows_refunds_and_attributes():
    game = PvPGame()
    player = game.add_player_locked()
    await game.handle_message(player.id, {"type": "select_class", "classId": "mage"})
    await game.handle_message(player.id, {"type": "select_team", "team": "blue"})
    snapshot = await game.snapshot(player.id)
    assert snapshot["maxSpells"] == MAX_PVP_SPELLS == 6
    spells = [key for key, spell in game.abilities.items() if spell["classId"] == "mage"]
    for key in spells:
        await game.handle_message(player.id, {"type": "toggle_build", "choice": "spell:" + key})
    assert player.abilities == spells[:6]
    assert len(player.build) == 6
    await game.handle_message(player.id, {"type": "ready", "ready": True})
    assert not player.ready
    for key in [spells[2], spells[-1]]:
        await game.handle_message(player.id, {"type": "toggle_build", "choice": "spell:" + key})
    assert spells[2] not in player.ability_slots and player.ability_slots[spells[-1]] == 3
    for _ in range(BUILD_POINTS - MAX_PVP_SPELLS):
        await game.handle_message(player.id, {"type": "toggle_build", "choice": "stat:armor"})
    await game.handle_message(player.id, {"type": "ready", "ready": True})
    assert player.ready
    # Even an invalid internal preset must not be allowed through Ready.
    player.build[-1] = "spell:" + spells[2]
    assert not game._valid_build_locked(player)


@pytest.mark.asyncio
async def test_lobby_bindings_survive_edits_countdown_and_rematch():
    game = PvPGame()
    player = game.add_player_locked()

    async def send(kind, **fields):
        await game.handle_message(player.id, {"type": kind, **fields})

    await send("select_class", classId="mage")
    await send("quick_build")
    first, second = player.abilities[:2]
    replacement = next(key for key, spell in game.abilities.items()
                       if spell["classId"] == player.class_id and key not in player.abilities)
    original = player.ability_slots.copy()
    for invalid in [True, "4", 2.5, 0, 13]:
        await send("set_ability_slot", abilityId=first, slot=invalid)
    for unknown in ["warrior_strike", replacement, None, [], {}]:
        await send("set_ability_slot", abilityId=unknown, slot=2)
    assert player.ability_slots == original
    await send("set_ability_slot", abilityId=first, slot=11)
    await send("toggle_build", choice="spell:" + second)
    await send("toggle_build", choice="spell:" + replacement)
    assert player.ability_slots[first] == 11 and player.ability_slots[replacement] == 1
    await send("select_team", team="blue")
    rival = game._add_bot_locked("red", "priest", "Rival", True)
    await send("ready", ready=True)
    countdown = game.countdown_until
    await send("set_ability_slot", abilityId=first, slot=1)
    assert countdown and countdown == game.countdown_until
    slots = (await game.snapshot(player.id))["players"][player.id]["abilitySlots"].copy()
    assert slots[first] == 1 and slots[replacement] == 11
    game._start_match_locked()
    assert game.match_state == "running" and player.ability_slots == slots
    await game.handle_message(rival.id, {"type": "surrender"})
    await send("rematch")
    assert game.match_state == "lobby" and player.ability_slots == slots
    await send("select_class", classId="warrior")
    assert not player.abilities and not player.ability_slots and not player.ready
    await send("quick_build")
    assert len(player.ability_slots) == MAX_PVP_SPELLS
    await send("reset_build")
    assert not player.build and not player.abilities and not player.ability_slots


@pytest.mark.asyncio
async def test_saved_build_restores_hotkeys_and_repeated_attributes_in_one_lobby_update():
    game = PvPGame()
    player = game.add_player_locked()
    await game.handle_message(player.id, {"type": "select_class", "classId": "mage"})
    await game.handle_message(player.id, {"type": "select_team", "team": "blue"})
    await game.handle_message(player.id, {"type": "quick_build"})
    game._add_bot_locked("red", "warrior", "Rival", True)
    await game.handle_message(player.id, {"type": "ready", "ready": True})
    assert player.ready and game.countdown_until
    preset = {"type": "load_build", "classId": "mage",
              "build": ["spell:mage_blink", "stat:armor", "spell:mage_frost_nova"] + ["stat:max_health"] * 7,
              "abilitySlots": {"mage_blink": 12, "mage_frost_nova": 2}}
    await game.handle_message(player.id, preset)
    assert not player.ready and not game.countdown_until
    assert player.build == preset["build"] and player.ability_slots == preset["abilitySlots"]
    assert player.abilities == ["mage_blink", "mage_frost_nova"]
    assert player.stats["maxHealth"] == pytest.approx(game.classes["mage"]["baseStats"]["maxHealth"] * 1.56)
    await game.handle_message(player.id, {"type": "ready", "ready": True})
    assert player.ready
    game._start_match_locked()
    await game.handle_message(player.id, preset | {"build": ["stat:armor"], "abilitySlots": {}})
    assert player.build == preset["build"]


@pytest.mark.asyncio
async def test_invalid_or_obsolete_saved_build_never_partially_replaces_current_build():
    game = PvPGame()
    player = game.add_player_locked()
    await game.handle_message(player.id, {"type": "select_class", "classId": "rogue"})
    await game.handle_message(player.id, {"type": "quick_build"})
    await game.handle_message(player.id, {"type": "select_team", "team": "blue"})
    await game.handle_message(player.id, {"type": "ready", "ready": True})
    original = player.build.copy(), player.ability_slots.copy(), player.stats.copy()
    preset = {"type": "load_build", "classId": "rogue", "build": ["spell:rogue_vanish"],
              "abilitySlots": {"rogue_vanish": 4}}
    for invalid in [
        {"classId": "mage"}, {"build": [[]]}, {"build": ["spell:rogue_vanish"] * 2},
        {"build": ["spell:rogue_vanish", "stat:max_resource"]},
        {"build": ["spell:rogue_vanish", "stat:removed"]},
        {"build": ["spell:rogue_vanish", "stat:move_speed"]},
        {"build": ["spell:rogue_vanish"] + ["stat:max_health"] * BUILD_POINTS},
        {"build": ["spell:mage_blink"], "abilitySlots": {"mage_blink": 1}},
        {"build": ["spell:rogue_vanish", "spell:rogue_sprint"], "abilitySlots": {"rogue_vanish": 1, "rogue_sprint": 1}},
        {"abilitySlots": {}}, {"abilitySlots": {"rogue_vanish": True}},
        {"abilitySlots": {"rogue_vanish": []}}, {"abilitySlots": {"rogue_vanish": 13}},
    ]:
        await game.handle_message(player.id, preset | invalid)
        assert player.ready and (player.build, player.ability_slots, player.stats) == original
