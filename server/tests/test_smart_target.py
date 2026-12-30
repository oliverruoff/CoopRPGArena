import asyncio
import time

from app.game import Game
from app.pvp_game import PvPGame, BUILD_POINTS


def mage_and_enemies():
    game = Game()
    player = game.add_player_locked()
    player.class_id = "mage"
    player.stats = dict(game.classes["mage"]["baseStats"])
    player.abilities = ["mage_fireball"]
    player.resource = 100
    player.x = player.z = 0
    game.match_state = "running"
    game.map_objects = []
    far = game.spawn_enemy_locked("brute", {"x": 0, "z": 12})
    near = game.spawn_enemy_locked("brute", {"x": 0, "z": 7})
    return game, player, far, near


def test_single_press_acquires_closest_visible_enemy_and_casts():
    game, mage, far, near = mage_and_enemies()
    hidden = game.spawn_enemy_locked("brute", {"x": 4, "z": 0})
    game.map_objects = [{"type": "tree", "x": 2, "z": 0, "radius": .8, "blocksSight": True}]
    mage.target_id = "vanished"
    asyncio.run(game.handle_message(mage.id, {"type": "cast_ability", "abilitySlot": 1}))
    assert mage.casting["targetId"] == mage.target_id == near.id
    assert not hidden.alerted and not far.alerted


def test_dont_switch_a_living_target_or_pull_outside_spell_range():
    game, mage, far, near = mage_and_enemies()
    mage.target_id = far.id
    far.z = 24
    game._cast_ability_locked(mage, 1)
    assert mage.target_id == far.id and not mage.casting
    mage.target_id = None
    near.z = 21
    game._cast_ability_locked(mage, 1)
    assert not mage.casting and not mage.target_id and mage.resource == 100
    assert not mage.cooldowns


def test_pvp_does_not_target_invisible_opponents_or_teammates():
    game = PvPGame()
    # The fixed lane at z=11 needs clear sight. A pillar blocks it on Moonwake.
    game._choose_arena_locked("skyreach")
    party = []
    for team in ("blue", "blue", "red", "red"):
        player = game.add_player_locked()
        player.team = team
        player.class_id = "mage"
        player.build = ["spell:mage_fireball"] + ["stat:max_health"] * (BUILD_POINTS-1)
        game._preview_stats_locked(player)
        player.ready = True
        party.append(player)
    game._start_match_locked()
    game.gates_open_at = 0
    for p, x in zip(party, [0, 1, 2, 5]):
        p.x, p.y, p.z = x, 0, 11
    mage, _, invisible, visible = party
    invisible.stealth_until = time.monotonic() + 8
    game._cast_locked(mage, mage.ability_slots["mage_fireball"], None)
    assert mage.target_id == mage.casting["targetId"] == visible.id


def test_removing_one_blessing_reopens_ready_and_preserves_the_other_two():
    async def run():
        game = Game()
        p = game.add_player_locked()
        await game.handle_message(p.id, {"type": "select_class", "classId": "mage"})
        for bonus in ("max_health", "spell_power", "max_health"):
            await game.handle_message(p.id, {"type": "choose_lobby_upgrade", "upgradeId": bonus})
        await game.handle_message(p.id, {"type": "ready", "ready": True})
        assert p.ready
        for index in (-1, 3, False, "1"):
            await game.handle_message(p.id, {"type": "remove_lobby_upgrade", "index": index})
            assert p.ready
        await game.handle_message(p.id, {"type": "remove_lobby_upgrade", "index": 1})
        assert not p.ready and p.lobby_upgrade_points == 1
        assert [bonus["id"] for bonus in p.lobby_upgrades] == ["max_health", "max_health"]
        assert p.stats["spellPower"] == p.base_stats["spellPower"]
    asyncio.run(run())
