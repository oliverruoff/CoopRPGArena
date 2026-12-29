import time

from app.game import Game
from app.pvp_game import PvPGame, load_json


def test_pvp_overrides_reach_combat_and_tooltips_without_changing_coop():
    arena = PvPGame()
    coop = Game()
    snapshot = arena._snapshot_locked()
    balance = load_json("pvp_balance.json")
    classes = load_json("classes.json")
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
            assert tuned == original | fields
    assert arena.abilities["warrior_shield_wall"] != coop.abilities["warrior_shield_wall"]
    assert arena.classes["mage"]["baseStats"] != coop.classes["mage"]["baseStats"]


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
