"""Direct PvE attacks and the shared caster wand reach."""
import time

import pytest

from app.game import Game
from app.naxx import NaxxGame
from app.pvp_game import PvPGame
from app.raid import RaidGame
from app.spire import SpireGame


def fight(kind, hero):
    game = kind()
    player = game.add_player_locked()
    game._equip_bot_locked(player, hero)
    game._start_match_locked()
    if kind == NaxxGame:
        game._preview_locked(1)
    game.map_objects.clear()
    enemy = next(iter(game.enemies.values()))
    game.enemies = {enemy.id: enemy}
    player.x = player.z = enemy.z = 0
    enemy.x = 1
    enemy.alerted, enemy.target_id = True, player.id
    enemy.special_attack_at = float("inf")
    return game, player, enemy


@pytest.mark.parametrize("kind", [Game, RaidGame, SpireGame, NaxxGame])
def test_auto_hits_one_target_between_warnings_and_respects_cooldown(kind):
    game, tank, enemy = fight(kind, "warrior")
    now = time.monotonic() + 3
    game._tick_enemies_locked(now, .05)
    assert enemy.casting and not any(e["type"] == "auto_attack" for e in game.events)
    end = enemy.casting["endAt"]
    game._tick_enemies_locked(end, .05)
    game._tick_ground_effects_locked(end)
    assert not game.ground_effects
    before = tank.hp
    game._tick_enemies_locked(end + .3, .05)
    game._tick_enemies_locked(end + .4, .05)
    auto, = [e for e in game.events if e["type"] == "auto_attack"]
    assert auto["sourceId"] == enemy.id and auto["targetId"] == tank.id and auto["kind"] == "melee"
    assert before - tank.hp == pytest.approx(.25 * enemy.damage * 100 / (100 + tank.stats["armor"]))
    assert not game.ground_effects


@pytest.mark.parametrize("unit,kind,school", [("archer", "arrow", "physical"), ("sorcerer", "bolt", "arcane")])
def test_ranged_auto_requires_clear_sight_and_applies_shields_then_death(unit, kind, school):
    game, player, _ = fight(Game, "warrior")
    game.enemies.clear()
    enemy = game.spawn_enemy_locked(unit, dict(x=7, z=0))
    now = time.monotonic()
    enemy.alerted, enemy.target_id = True, player.id
    enemy.auto_attack_at, enemy.attack_at = now, now + 10
    enemy.special_attack_at = now + 10
    player.shield = 10
    game.map_objects = [dict(x=3, z=0, radius=1, blocksSight=True)]
    game._tick_enemies_locked(now, .05)
    assert player.shield == 10 and enemy.auto_attack_at == now
    game.map_objects.clear()
    game._tick_enemies_locked(now, .05)
    assert 0 < player.shield < 10 and player.damage_taken == 0
    auto, = [e for e in game.events if e["type"] == "auto_attack"]
    assert auto["kind"] == kind and auto["school"] == school
    player.shield, player.hp = 0, 1
    game._tick_enemies_locked(enemy.auto_attack_at, .05)
    assert player.dead and player.deaths == 1


@pytest.mark.parametrize("unit", ["arena_overlord", "tidecaller", "storm_drake", "thorn_king",
                                  "sun_empress", "void_hydra", "hourglass"])
def test_wave_boss_fires_repeatedly_while_chasing_a_hunter(unit):
    game, hunter, _ = fight(Game, "hunter")
    game.enemies.clear()
    boss = game.spawn_enemy_locked(unit, dict(x=18, z=0))
    boss.alerted, boss.target_id, boss.special_attack_at = True, hunter.id, float("inf")
    now = time.monotonic()
    before = hunter.hp
    game._tick_enemies_locked(now, .05)
    assert boss.x < 18 and boss.auto_attack_at > now and hunter.hp == before
    for i in range(2):
        x = boss.x
        hunter.x = x - 18
        game._tick_enemies_locked(boss.auto_attack_at, .05)
        assert boss.x < x
        hit = .75 * boss.damage * 100 / (100 + hunter.stats["armor"])
        assert before - hunter.hp == pytest.approx((i + 1) * hit)
    shots = [e for e in game.events if e["type"] == "auto_attack"]
    assert len(shots) == 2
    assert all(e["sourceId"] == boss.id and e["targetId"] == hunter.id and e["kind"] == "bolt"
               and e["school"] == game.bosses[unit]["rangedSchool"] for e in shots)


def test_wave_boss_shot_obeys_cover_range_and_shared_melee_timer():
    game, hunter, _ = fight(Game, "hunter")
    game.enemies.clear()
    boss = game.spawn_enemy_locked("arena_overlord", dict(x=25, z=0))
    boss.alerted, boss.target_id, boss.special_attack_at = True, hunter.id, float("inf")
    now = time.monotonic()
    boss.auto_attack_at, boss.attack_at = now, now + 30
    before = hunter.hp
    game._tick_enemies_locked(now, .05)
    assert hunter.hp == before
    boss.x = 18
    game.map_objects = [dict(x=9, z=0, radius=1, blocksSight=True)]
    game._tick_enemies_locked(now + .1, .05)
    assert hunter.hp == before and boss.auto_attack_at == now
    game.map_objects.clear()
    game._tick_enemies_locked(now + .2, .05)
    after = hunter.hp
    assert after < before
    boss.x = 1
    game._tick_enemies_locked(now + .3, .05)
    assert hunter.hp == after
    game._tick_enemies_locked(boss.auto_attack_at, .05)
    assert [e["kind"] for e in game.events if e["type"] == "auto_attack"] == ["bolt", "melee"]


@pytest.mark.parametrize("kind", [Game, RaidGame, SpireGame, NaxxGame, PvPGame])
@pytest.mark.parametrize("hero,school,spell", [("mage", "arcane", "mage_fireball"),
                                                ("priest", "holy", "priest_smite"),
                                                ("warlock", "shadow", "warlock_shadow_bolt")])
def test_caster_wand_needs_no_mana_and_honors_range(kind, hero, school, spell):
    now = time.monotonic()
    if kind == PvPGame:
        game = kind()
        player, enemy = game.add_player_locked(), game.add_player_locked()
        player.class_id, enemy.class_id = hero, "warrior"
        player.team, enemy.team = "blue", "red"
        game.match_state, game.selected_arena = "running", "skyreach"
        for actor in (player, enemy):
            actor.spectator = False
            game._preview_stats_locked(actor)
            actor.hp = actor.stats["maxHealth"]
            actor.x = actor.z = 0
        tick = lambda: game._tick_player_locked(player, now, 0)
    else:
        game, player, enemy = fight(kind, hero)
        tick = lambda: game._tick_players_locked(now, 0)
    player.resource = player.auto_attack_at = player.stats["critChance"] = 0
    player.target_id = enemy.id
    enemy.x = 20
    before = enemy.hp
    tick()
    assert enemy.hp == before and not player.auto_attack_at
    enemy.x = 10
    tick()
    # Even on a fully built raid hero, a wand is weaker than half a spell.
    effect = game.abilities[spell]["effects"][0]
    spell_hit = effect["amount"] + player.stats["spellPower"] * effect["scaling"]["coefficient"]
    assert 0 < before - enemy.hp < spell_hit * .5 and player.auto_attack_at > now
    hit, = [e for e in game.events if e.get("abilityId") == "auto_attack"]
    assert hit["school"] == school and hit["targetId"] == enemy.id
    assert player.resource == (0 if kind == PvPGame else 2)


@pytest.mark.parametrize("arena", ["emberfall", "suncrest"])
@pytest.mark.parametrize("hero", ["mage", "priest", "warlock"])
def test_battleground_wands_reach_across_open_terrain(arena, hero):
    game = PvPGame()
    caster, enemy = game.add_player_locked(), game.add_player_locked()
    game._select_mode_locked(caster, "battleground")
    game._choose_arena_locked(arena)
    for player, team in [(caster, "blue"), (enemy, "red")]:
        player.team, player.class_id, player.spectator = team, hero, False
        game._equip_kit_locked(player)
        game._preview_stats_locked(player)
        player.ready = True
    game._start_match_locked()
    game.gates_open_at = 0
    for player, x in [(caster, -5), (enemy, 5)]:
        player.x, player.z = x, 0
        player.y = game._surface_height_locked(x, 0, 0)
    caster.auto_attack_at, caster.resource, caster.target_id = 0, 0, enemy.id
    game._tick_player_locked(caster, time.monotonic(), 0)
    assert 0 < enemy.hp < enemy.stats["maxHealth"]
    assert caster.resource == 0 and caster.auto_attack_at > 0
    assert any(e["type"] == "auto_attack" and e["targetId"] == enemy.id for e in game.events)
