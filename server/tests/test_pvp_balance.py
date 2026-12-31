import time

import pytest

from app.game import Game
from app.pvp_game import PvPGame, load_json


def test_lay_on_hands_is_excluded_from_arena_catalog_and_selections():
    game = PvPGame()
    player = game.add_player_locked()
    player.class_id = "paladin"
    spell = "paladin_lay_on_hands"
    game._toggle_build_locked(player, "spell:" + spell)
    assert not player.build
    game._load_build_locked(player, {"classId": "paladin", "build": ["spell:" + spell], "abilitySlots": {spell: 1}})
    assert not player.build and not player.ability_slots
    assert spell not in game._snapshot_locked(player.id)["abilities"]
    assert spell in Game().abilities


@pytest.mark.parametrize("key,periodic", [
    ("auto_attack", False), ("mage_fireball", False), ("priest_shadow_word_pain", True),
    ("shaman_searing_totem", False), ("warlock_summon_imp", False),
])
def test_arena_damage_reduced_again_before_absorption(key, periodic):
    game = PvPGame()
    a, b = game.add_player_locked(), game.add_player_locked()
    a.team, b.team = "blue", "red"
    b.hp, b.shield = 100, 8
    game._damage_locked(a, b, 100, "fire", key, periodic=periodic)
    assert b.shield == 0 and b.hp == 44
    assert a.damage_dealt == b.damage_taken == 56


def test_pvp_overrides_reach_combat_and_tooltips_without_changing_coop():
    arena = PvPGame()
    coop = Game()
    snapshot = arena._snapshot_locked()
    balance = load_json("pvp_balance.json")
    classes = load_json("classes.json")
    for hero in classes:
        assert snapshot["classes"][hero]["arenaDamageMultiplier"] == arena.damage_multiplier
        assert "arenaDamageMultiplier" not in coop.classes[hero]
    for hero, changes in balance["baseStats"].items():
        assert snapshot["classes"][hero]["baseStats"] == classes[hero]["baseStats"] | changes
        for stat in changes:
            assert coop.classes[hero]["baseStats"][stat] == classes[hero]["baseStats"][stat]
    for key, changes in balance["effects"].items():
        effects = snapshot["abilities"][key]["effects"]
        for kind, fields in changes.items():
            original, = [e for e in coop.abilities[key]["effects"] if e["type"] == kind]
            tuned, = [e for e in effects if e["type"] == kind]
            assert fields.keys() <= original.keys() | {"radius"}
            expected = original | fields
            if tuned.get("scaling") != expected.get("scaling"):
                # Power-based hits are reweighted after arena overrides.
                hero = arena.abilities[key]["classId"]
                base = arena.classes[hero]["baseStats"][expected["scaling"]["stat"]]
                def at_base(effect):
                    return effect["amount"] + base * effect["scaling"]["coefficient"]
                assert at_base(tuned) == pytest.approx(at_base(expected))
                assert tuned["scaling"]["coefficient"] > expected["scaling"]["coefficient"]
                expected.update(amount=tuned["amount"], scaling=tuned["scaling"])
            assert tuned == expected
    assert arena.abilities["warrior_shield_wall"] != coop.abilities["warrior_shield_wall"]
    assert arena.classes["mage"]["baseStats"] != coop.classes["mage"]["baseStats"]


def test_frost_nova_keeps_scaling_radius_and_freeze_with_lower_base_damage():
    for game, damage in ((Game(), 16), (PvPGame(), 20)):
        hit, freeze = game._snapshot_locked()["abilities"]["mage_frost_nova"]["effects"]
        assert hit["amount"] == damage
        assert hit["scaling"] == {"stat": "spellPower", "coefficient": .35}
        assert freeze["type"] == "root"
        assert hit["radius"] == freeze["radius"] == 6 and freeze["duration"] == 3


def test_shaman_moves_into_healing_totem_range_before_spending_mana():
    game = PvPGame()
    game._choose_arena_locked("skyreach")
    ally = game._add_bot_locked("blue", "warrior", "Tank", True)
    ally.is_bot = False
    bot = game._add_bot_locked("blue", "shaman", "Support", True)
    game._add_bot_locked("red", "warrior", "Rival", True)
    game._start_match_locked()
    game.gates_open_at = 0
    bot.cooldowns["shaman_riptide"] = time.monotonic() + 5
    ally.x, ally.z, ally.hp = 0, 0, 10
    bot.x, bot.z = -10, 0
    game._drive_bot_locked(bot)
    assert bot.input and not game.ground_effects
    bot.x = -5
    game._drive_bot_locked(bot)
    assert game.ground_effects[0]["abilityId"] == "shaman_healing_stream_totem"


def test_arena_riptide_pulses_for_nearby_teammates_but_not_foes_or_distant_allies():
    game = PvPGame()
    game._choose_arena_locked("skyreach")
    shaman = game._add_bot_locked("blue", "shaman", "Support", True)
    shaman.is_bot = False
    ally = game._add_bot_locked("blue", "warrior", "Tank", True)
    far = game._add_bot_locked("blue", "mage", "Far", True)
    enemy = game._add_bot_locked("red", "hunter", "Rival", True)
    game._start_match_locked()
    game.gates_open_at = 0
    for player, x in zip((shaman, ally, far, enemy), (0, 3, 10, 4)):
        player.x, player.z, player.hp = x, 0, 25
    game._cast_locked(shaman, shaman.ability_slots["shaman_riptide"], None)
    assert ally.hp == shaman.hp > 25
    assert enemy.hp == far.hp == 25 and not enemy.hots and not far.hots
    now = time.monotonic()
    for player in (ally, shaman):
        game._tick_periodics_locked(player, now)
    assert ally.hp > shaman.hp
    game._tick_periodics_locked(shaman, now + 1.01)
    assert ally.hp == shaman.hp


@pytest.mark.parametrize("arena", ["emberfall", "suncrest"])
def test_battleground_spell_reach_is_shared_by_the_catalog_and_combat(arena):
    game = PvPGame()
    a, b = game.add_player_locked(), game.add_player_locked()
    original = game.abilities
    game._select_mode_locked(a, "battleground")
    game._choose_arena_locked(arena)
    book = game._snapshot_locked(a.id)["abilities"]
    for key in ("mage_fireball", "mage_blizzard", "priest_heal", "priest_barrier", "warlock_shadow_bolt",
                "druid_rejuvenation", "druid_moonfire", "shaman_healing_wave", "shaman_lightning_bolt",
                "paladin_flash_of_light"):
        assert book[key]["range"] == round(original[key]["range"] * 1.12, 2)
        assert book[key]["effects"] == original[key]["effects"]
    for key in ("hunter_power_shot", "hunter_arrow_barrage", "warrior_charge", "priest_leap_of_faith",
                "druid_wild_charge", "deathknight_death_grip", "rogue_shadowstep", "shaman_primal_strike",
                "druid_rake", "mage_frost_nova", "paladin_hammer_of_justice"):
        assert book[key] == original[key]
    game._select_mode_locked(a, "teams")
    assert game.abilities == original and game.abilities["mage_fireball"]["range"] == 20
    game._select_mode_locked(a, "battleground")
    game._choose_arena_locked(arena)
    for player, side in ((a, "blue"), (b, "red")):
        player.class_id, player.team, player.ready = "mage", side, True
        game._equip_kit_locked(player)
    game._start_match_locked()
    game.gates_open_at = 0
    a.x, a.z, a.y = 0, 0, 4
    b.x, b.z, b.y = -22.41, 0, 4
    a.target_id = b.id
    # Isolate range from differences in landforms.
    game._has_los_locked = lambda *_: True
    game._cast_locked(a, a.ability_slots["mage_fireball"], None)
    assert a.casting is None
    b.x = -22.4
    game._cast_locked(a, a.ability_slots["mage_fireball"], None)
    assert a.casting["abilityId"] == "mage_fireball"
    game._finish_cast_locked(a, "mage_fireball", b.id, None, True)
    assert b.hp < b.stats["maxHealth"]


def test_battleground_bot_uses_extra_range_on_stationary_cast():
    game = PvPGame()
    game.mode, game.arena_choice = "battleground", "suncrest"
    mage = game._add_bot_locked("blue", "mage", None, True)
    rival = game._add_bot_locked("red", "priest", None, True)
    rival.is_bot = False
    game._start_match_locked()
    game.gates_open_at = time.monotonic()
    mage.x, mage.z, mage.y = -123, 205, 22
    rival.x, rival.z, rival.y = -102.95, 205, 22
    game._drive_bot_locked(mage)
    assert mage.casting and mage.casting["abilityId"] in ("mage_fireball", "mage_frostbolt")
    assert not mage.input
