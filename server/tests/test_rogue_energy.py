from app.game import Game
from app.pvp_game import PvPGame


def test_energy_is_fixed_through_lobby_and_max_level():
    game = Game()
    player = game.add_player_locked()
    player.class_id = "rogue"
    player.stats = dict(game.classes["rogue"]["baseStats"])
    player.lobby_upgrade_points = 3
    game._choose_lobby_upgrade_locked(player, "max_resource")
    assert player.lobby_upgrade_points == 3 and not player.lobby_upgrades
    player.resource = 53
    game._give_xp_locked(player, sum(game._level_xp(n) for n in range(1, game.constants["maxLevel"])))
    assert player.level == game.constants["maxLevel"]
    assert player.stats["maxResource"] == 100
    assert player.resource == 53
    assert all(choice["id"] != "max_resource" for choice in player.pending_upgrades)


def test_pvp_energy_limit_survives_rebuilds():
    game = PvPGame()
    player = game.add_player_locked()
    player.class_id = "rogue"
    game._preview_stats_locked(player)
    game._toggle_build_locked(player, "stat:max_resource")
    assert not player.build
    player.build = ["stat:max_resource"]
    game._rebuild_stats_locked(player)
    assert player.stats["maxResource"] == 100
