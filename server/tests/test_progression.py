"""Co-op levels, choices and the transition to endless waves."""
import time

import pytest

from app.game import Game


@pytest.mark.parametrize("hero", list(Game().classes))
def test_exactly_the_two_new_skills_unlock_at_level_ten(hero):
    game = Game()
    player = game.add_player_locked()
    player.class_id = hero
    game._start_match_locked()
    gated = {key for key, a in game.abilities.items()
             if a["classId"] == hero and any(e["type"] == "tactical" for e in a["effects"])}
    assert len(gated) == 2
    game._give_xp_locked(player, 6579)
    assert player.level == 9
    choices = {u["abilityId"] for u in player.pending_upgrades if "abilityId" in u}
    assert not choices & gated
    for key in gated:
        game._choose_upgrade_locked(player, "learn:" + key)
        assert key not in player.abilities
    assert player.pending_upgrade_count == 8
    game._give_xp_locked(player, 1)
    assert player.level == 10
    assert {u["abilityId"] for u in player.pending_upgrades if "abilityId" in u} == choices | gated
    for key in gated:
        game._choose_upgrade_locked(player, "learn:" + key)
        assert key in player.abilities
    assert player.pending_upgrade_count == 7


def test_progress_bar_and_all_59_upgrades_survive_level_cap():
    game = Game()
    player = game.add_player_locked()
    player.class_id = "rogue"
    game._start_match_locked()
    assert game.constants["maxLevel"] == 60
    total = sum(game._level_xp(level) for level in range(1, 60))
    game._give_xp_locked(player, total - 1)
    view = game._player_dict(player, time.monotonic())
    assert view["level"] == 59 and view["xp"] == view["xpToNextLevel"] - 1
    game._give_xp_locked(player, 1000)
    game._give_xp_locked(player, 1000)
    view = game._player_dict(player, time.monotonic())
    assert view["level"] == 60 and view["xp"] == view["xpToNextLevel"] == 0
    assert player.pending_upgrade_count == 59
    for _ in range(8):
        game._choose_upgrade_locked(player, "cooldown_reduction")
    game._choose_upgrade_locked(player, "cooldown_reduction")
    assert player.pending_upgrade_count == 51 and player.stats["cooldownReduction"] == pytest.approx(.4)
    for _ in range(51):
        game._choose_upgrade_locked(player, player.pending_upgrades[0]["id"])
    assert not player.pending_upgrades and not player.pending_upgrade_count
    game._restart_to_lobby_locked()
    assert player.level == 1 and not player.stat_ranks


@pytest.mark.parametrize("size", [1, 2, 3, 4, 5, 6, 21])
def test_real_wave_rewards_reach_level_60_in_the_endless_chapters(size):
    game = Game()
    for slot in range(size):
        player = game.add_player_locked(bot=slot >= 6)
        player.class_id = "mage"
    game._start_match_locked()
    for wave in range(1, 81):
        if wave > 1:
            game._start_wave_locked(wave)
        if game.wave.get("special") == "skyfire":
            game.wave_event.tick(game, game.wave_event.start + 60)
        if game.wave_event and game.wave_event.reserves:
            game.wave_event.release_pairs(game, game.wave_event.start + 13)
        for key in list(game.enemies):
            game._kill_enemy_locked(key)
        if wave == 50:
            assert 30 < player.level < 60
        if player.level == 60:
            break
    assert all(p.level == 60 for p in game.players.values())
