"""Playable route, live casts, authority and encounter transitions."""
import json
import math
import time

import pytest

from app import tactics
from app.encounters import in_danger
from app.naxx import NaxxGame
from app.naxx_dungeon import WINGS
from app.naxx_nav import HALLS
from app.naxx_attacks import ATTACKS, DANCE, LANES
from app.naxx_data import (OPENING, RIDERS, ROOMS, SPIRITS, TWINS, WingSeals, npc)


@pytest.fixture
def clock(monkeypatch):
    stamp = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: stamp[0])
    return stamp


def party(*classes):
    game = NaxxGame()
    for role in classes:
        game._equip_bot_locked(game.add_player_locked(), role)
    game._start_match_locked()
    return game, list(game.players.values())


def encounter(number, *classes):
    game, players = party(*(classes or ("hunter",)))
    game._preview_locked(number)
    game.enemies.clear()
    boss = game._spawn_boss_locked(time.monotonic())
    for i, p in enumerate(players):
        p.x, p.z = 0, 9 + i
        p.stats.update(maxHealth=4000, armor=0)
        p.hp = 4000
    for enemy in game.enemies.values():
        enemy.alerted, enemy.target_id = True, players[0].id
    return game, boss, players


def kill(game, player, foe):
    game._damage_enemy_locked(player, foe, 1_000_000, "physical", 1, "auto_attack")


def find(game, unit):
    return next(e for e in game.enemies.values() if e.type == unit)


def cast(game, source, target, key, clock):
    game._start_enemy_cast_locked(source, target, key, clock[0])
    assert source.casting["abilityId"] == key
    clock[0] = source.casting["endAt"]
    source.casting = None
    game._resolve_warnings_locked(clock[0])


def test_lobby_static_guide_includes_every_hostile_and_real_model_scale(clock):
    game = NaxxGame()
    snapshot = game._snapshot_locked()
    guide = snapshot["raidGuide"]
    ids = {room["id"] for room in guide} | {u["id"] for room in guide for u in room["guards"]}
    assert len(guide) == 15
    assert len(game.bosses) == 18
    assert len(game.enemies_data) == 88
    assert ids == set(game.bosses) | set(game.enemies_data)
    assert all(unit.startswith("nx_") and unit[3:].isdigit() for unit in ids)
    assert {a["id"] for room in guide for a in room["attacks"]} == set(ATTACKS)
    assert {i: row["seal"] for i, row in enumerate(guide, 1) if row["seal"]} == WingSeals.names
    for unit in ids:
        enemy = game.spawn_enemy_locked(unit, dict(x=0, z=0))
        assert enemy.model_size > 0 and enemy.hit_radius > 0
        assert enemy.attack_range > enemy.hit_radius
    json.dumps(game._snapshot_locked(), allow_nan=False)


@pytest.mark.asyncio
@pytest.mark.parametrize("order", [range(1, 16), (10, 11, 12, 13, 4, 5, 6, 1, 2, 3, 7, 8, 9, 14, 15),
                                   (2, 3, 1, 6, 5, 4, 9, 7, 8, 13, 12, 10, 11, 14, 15)])
async def test_real_kills_through_all_fifteen_rooms_health_gates_and_final_score(clock, order):
    game, (hero,) = party("warrior")
    for rank, number in enumerate(order, 1):
        room = ROOMS[number-1]
        if game.choosing:
            # Choose by walking into the diagonal passage from the atrium.
            assert not game.enemies
            first = next(i for i, end in WINGS.items() if i <= number <= end)
            hero.x, hero.z = {1: (36, 36), 4: (36, -36), 7: (-36, -36), 10: (-36, 36)}[first]
            game._tick_players_locked(clock[0], 0)
        if game.wave["number"] != number:
            hero.x, hero.z = game._local(HALLS[number]["spawn"])
            game._populate(clock[0])
        assert game.wave["number"] == number and game.chamber == room
        assert all(obj["blocksSight"] and abs(obj["x"]) > obj["radius"] + .55 for obj in game.map_objects)
        if room.packs and game.stage != "boss":
            assert game.stage == "trash"
            hero.x = hero.z = 0
            clock[0] += .3
            game._tick_players_locked(clock[0], 0)
        assert game.stage == "boss" and game._boss().type == room.boss
        if number == 14:
            corridor = (*game._local((-128, 28)), *game._local((-141, 28)))
            assert game._line_of_sight_blocked_locked(*corridor)
        assert tuple(e.type for e in game.enemies.values() if e.id not in game.posts)[1:] == OPENING.get(room.boss, ())
        hero.hp = hero.stats["maxHealth"] - 55
        for _ in range(5):
            if game.stage != "boss":
                break
            for enemy in list(game.enemies.values()):
                kill(game, hero, enemy)
        assert not game.enemies and hero.legacy.run.waves == rank
        if number == 14:
            assert not game._line_of_sight_blocked_locked(*corridor)
        dungeon = game._snapshot_locked(hero.id)["raid"]["dungeon"]
        assert dungeon["defeated"] == sorted(order[:rank])
        assert set(dungeon["bosses"]) == set(order[rank:])
        assert game.wave["rank"] == rank
        assert not hero.legacy.run.offers and hero.legacy.run.equipped is None
        assert hero.stats["maxHealth"] - hero.hp == pytest.approx(55)
        if number == 15:
            break
        assert game.stage == "gate"
        await game.handle_message(hero.id, dict(type="raid_advance"))
        assert game.wave["number"] == number
        if game.ritual.locked:
            hero.x, hero.z = 0, 0
            await game.handle_message(hero.id, dict(type="raid_quench", room=number))
            assert game.ritual.channeler is None
            hero.x, hero.z = 0, 15
            await game.handle_message(hero.id, dict(type="raid_quench", room=number))
            clock[0] += 2.1
            await game.tick()
            assert game.ritual.quenched
        before = hero.hp
        hero.x, hero.z = game.exit
        game._tick_players_locked(clock[0], 0)
        assert hero.hp == before
    assert game.stage == game.match_state == "victory"
    assert hero.level == 1 and not hero.pending_upgrades and game.cleared == set(range(1, 16))
    assert game._snapshot_locked(hero.id)["raid"]["seals"] == {"count": 4, "total": 4}
    assert game.match_stats[hero.id]["kills"] == hero.kills


@pytest.mark.parametrize("number", range(1, 16))
def test_all_boss_casts_emit_authoritative_geometry_and_resolve(clock, number):
    game, leader, (hero,) = encounter(number)
    for key in game.chamber.rotation:
        boss = next(e for e in game.enemies.values() if e.boss and key in game.bosses[e.type]["rotation"])
        hero.hp, hero.dead = hero.stats["maxHealth"], False
        game.ground_effects.clear()
        game._start_enemy_cast_locked(boss, hero, key, clock[0])
        assert boss.casting["abilityId"] == key
        snapshot = game._snapshot_locked(hero.id)
        json.dumps(snapshot, allow_nan=False)
        effects = snapshot["groundEffects"]
        assert effects and all(e["abilityId"] == key and e["radius"] > 0 for e in effects)
        clock[0] = max(e["expiresAt"] for e in effects) + .01
        game._resolve_warnings_locked(clock[0])
        boss.casting = None


def test_anub_guards_hatch_and_swarm_moves_with_the_boss(clock):
    game, boss, (hero,) = encounter(1)
    kill(game, hero, find(game, npc(16573)))
    assert sum(e.type == npc(16698) for e in game.enemies.values()) == 2
    cast(game, boss, hero, "boss_nx_swarm", clock)
    assert sum(e.type == npc(16573) for e in game.enemies.values()) == 2
    after = hero.hp
    boss.x = 2
    game._resolve_warnings_locked(clock[0] + 1.7)
    assert game.ground_effects[0]["x"] == 2 and hero.hp < after


@pytest.mark.asyncio
@pytest.mark.parametrize("room,kind", [(2, "embrace"), (7, "wall"), (12, "tranquilize"), (15, "interrupt")])
async def test_counter_is_bound_to_valid_server_target_and_cooldown(clock, room, kind):
    game, boss, (hero,) = encounter(room)
    if room in (2, 12):
        game._tick_encounter(boss, clock[0])
        clock[0] += 10
        game._tick_encounter(boss, clock[0])
    else:
        for unit in list(game.enemies.values()):
            if room == 15 and unit is not boss:
                kill(game, hero, unit)
        game._start_enemy_cast_locked(boss, hero, game.chamber.rotation[0], clock[0])
    action = game._snapshot_locked(hero.id)["raid"]["counter"]
    assert action["kind"] == kind
    await game.handle_message(hero.id, dict(action, type="raid_counter", target="wrong"))
    assert not hero.cooldowns.get("nx_counter")
    await game.handle_message(hero.id, dict(action, type="raid_counter"))
    assert hero.cooldowns["nx_counter"] > clock[0]
    if room == 7:
        assert tactics.active(boss, "nx_wall", clock[0])
        assert tactics.active(game.enemies[action["target"]], "nx_spent", clock[0])
    elif room == 15:
        assert not boss.casting and not game.ground_effects
    else:
        assert not tactics.active(boss, "nx_frenzy", clock[0])
        if room == 2:
            assert action["target"] not in game.enemies


def test_maexxna_cocoon_can_be_destroyed_solo(clock):
    game, boss, (hero,) = encounter(3)
    cast(game, boss, hero, "boss_nx_wrap", clock)
    assert math.hypot(hero.x, hero.z) > 22
    assert tactics.active(hero, "nx_wrap", clock[0])
    hero.input, hero.direction = {"up": True}, (0, 1)
    hero.stats.update(autoAttackDamage=1000)
    x, z = hero.x, hero.z
    game._tick_players_locked(clock[0], .1)
    assert (hero.x, hero.z) == (x, z)
    assert all(unit.type != npc(16486) for unit in game.enemies.values())
    assert not tactics.active(hero, "nx_wrap", clock[0])


def test_noth_delayed_curse_and_balcony(clock):
    game, boss, (hero,) = encounter(4)
    cast(game, boss, hero, "boss_nx_plague", clock)
    assert hero.hp == 4000 and hero.dots
    game._tick_player_dots_locked(hero, clock[0]+6)
    assert hero.hp < 4000
    boss.hp *= .45
    game._tick_enemies_locked(clock[0], .1)
    assert game._gated and len(game._protection_sources(boss)) == 3
    kill(game, hero, boss)
    assert boss.id in game.enemies


def test_heigan_path_reverses_at_either_edge(clock):
    game, boss, (hero,) = encounter(5)
    for i, safe in enumerate(DANCE + (0,)):
        boss.rotation_index = i
        game._start_enemy_cast_locked(boss, hero, "boss_nx_dance", clock[0])
        assert [j for j, x in enumerate(LANES) if not any(in_danger(e, x, 0) for e in game.ground_effects)] == [safe]
        game._interrupt_enemy_locked(boss)


def test_loatheb_corruption_tracks_each_healer_and_spores_boost_nearby_damage(clock):
    game, boss, (priest, second) = encounter(6, "priest", "priest")
    priest.hp = 100
    game._finish_cast_locked(priest, "priest_heal", priest.id)
    assert tactics.active(priest, "nx_corrupted", clock[0])["endAt"] == clock[0] + 60
    assert not tactics.active(second, "nx_corrupted", clock[0])
    spore = game._summon(boss, npc(16286), clock[0], pos=(0, 9))
    kill(game, priest, spore)
    assert all(tactics.active(p, "nx_bloom", clock[0]) for p in (priest, second))


def test_loatheb_corruption_only_limits_friendly_holy_shock(clock):
    game, boss, (paladin,) = encounter(6, "paladin")
    key = "paladin_holy_shock"
    paladin.x, paladin.z, paladin.hp = boss.x, boss.z, 100
    game._finish_cast_locked(paladin, key, boss.id)
    assert boss.hp < boss.max_health and not tactics.active(paladin, "nx_corrupted", clock[0])
    clock[0] = paladin.cooldowns[key]
    game._finish_cast_locked(paladin, key, paladin.id)
    assert paladin.hp > 100 and tactics.active(paladin, "nx_corrupted", clock[0])
    clock[0] = paladin.cooldowns[key]
    hp = boss.hp
    game._finish_cast_locked(paladin, key, boss.id)
    assert boss.hp < hp


def test_gothik_living_to_spectral_gate(clock):
    game, boss, (hero,) = encounter(8)
    for enemy in list(game.enemies.values()):
        if not enemy.boss:
            assert enemy.x < 0
            kill(game, hero, enemy)
    assert len(game._protection_sources(boss)) == 4
    for enemy in list(game.enemies.values()):
        if not enemy.boss:
            assert enemy.x > 0
            kill(game, hero, enemy)
    assert not game._protection_sources(boss)


def test_four_horsemen_leave_spirits_and_share_their_corner_mark(clock):
    game, boss, (hero,) = encounter(9)
    hero.x, hero.z = boss.x, boss.z
    game._pulse(boss, "nx_mark_rider", clock[0])
    game._resolve_warnings_locked(clock[0]+2)
    kill(game, hero, boss)
    ghost = find(game, SPIRITS[boss.type])
    game._pulse(ghost, "nx_mark_rider", clock[0]+9)
    game._resolve_warnings_locked(clock[0]+11)
    assert tactics.active(hero, "nx_mark_"+boss.type, clock[0]+11)["stacks"] == 2
    assert len(game.enemies) == len(RIDERS)
    for unit in RIDERS[1:]:
        kill(game, hero, find(game, unit))
    assert game.stage == "gate" and not game.enemies


def test_patchwerk_hateful_selects_healthiest_high_threat_melee(clock):
    game, boss, (tank, other) = encounter(10, "warrior", "paladin")
    boss.threat = {tank.id: 500, other.id: 300}
    tank.hp = 500
    game._start_enemy_cast_locked(boss, tank, "boss_nx_hateful", clock[0])
    assert boss.casting["targetId"] == other.id
    boss.hp = .04 * boss.max_health
    game._tick_encounter(boss, clock[0])
    assert tactics.active(boss, "nx_frenzy", clock[0])


def test_grobbulus_injection_follows_carrier_then_leaves_cloud(clock):
    game, boss, (hero,) = encounter(11)
    game._start_enemy_cast_locked(boss, hero, "boss_nx_injection", clock[0])
    hero.x, hero.z = 6, 8
    game._resolve_warnings_locked(boss.casting["endAt"])
    assert len(game.ground_effects) == 4
    hero.x = 12
    assert all(e["x"] == 6 and e["abilityId"] == "nx_cloud" for e in game.ground_effects)


def test_gluth_decimates_and_consumes_zombies(clock):
    game, boss, (hero,) = encounter(12)
    chow = game._summon(boss, npc(16360), clock[0], pos=(0, -19))
    boss.hp = boss.max_health * .4
    game._reinforce_locked(boss, clock[0])
    game._resolve_warnings_locked(clock[0]+3.5)
    assert hero.hp == pytest.approx(200)
    assert chow.hp == pytest.approx(.05 * chow.max_health)
    chow.x, chow.z = boss.x, boss.z
    game._tick_guard(chow, boss, clock[0]+4, .1)
    assert chow.id not in game.enemies and boss.hp == pytest.approx(boss.max_health * .45)


def test_thaddius_twin_window_and_personal_polarity(clock):
    game, boss, (a, b) = encounter(13, "hunter", "mage")
    kill(game, a, find(game, TWINS[0]))
    game._resume_party_locked(20)
    clock[0] += 24
    game._tick_enemies_locked(clock[0], 0)
    assert len(game._protection_sources(boss)) == 1
    clock[0] += 1.1
    game._tick_enemies_locked(clock[0], 0)
    assert len(game._protection_sources(boss)) == 2
    for unit in TWINS:
        kill(game, a, find(game, unit))
    game.ground_effects.clear()
    cast(game, boss, a, "boss_nx_polarity", clock)
    assert "POSITIVE" in game._snapshot_locked(a.id)["raid"]["objective"]
    assert "NEGATIVE" in game._snapshot_locked(b.id)["raid"]["objective"]
    assert game._sign(a, clock[0]) * game._sign(b, clock[0]) == -1


def test_sapphiron_pillar_saves_only_hidden_target(clock):
    game, boss, (a, b) = encounter(14, "hunter", "mage")
    a.x, a.z, b.x, b.z = 12, -8, 0, 0
    cast(game, boss, b, "boss_nx_breath", clock)
    assert a.hp == 4000 and b.dead


def test_polarity_arcs_follow_charged_players_and_ignore_matching_signs(clock):
    game, boss, (a, b, c) = encounter(13, "hunter", "mage", "warrior")
    game._polarity(boss, clock[0])
    game._tick_encounter(boss, clock[0])
    game._tick_encounter(boss, clock[0]+4)
    b.x = 10
    game._resolve_warnings_locked(clock[0]+7)
    assert a.hp == b.hp == c.hp == 4000
    game._tick_encounter(boss, clock[0]+8)
    b.x = 0
    game._resolve_warnings_locked(clock[0]+11)
    assert a.hp == c.hp < 4000
    assert b.hp < a.hp


def test_kel_thuzad_opening_gate_and_five_guardians(clock):
    game, boss, (hero,) = encounter(15)
    kill(game, hero, boss)
    assert boss.hp == boss.max_health
    for enemy in list(game.enemies.values()):
        if enemy != boss:
            kill(game, hero, enemy)
    assert not game._protection_sources(boss)
    boss.hp *= .39
    for _ in range(8):
        game._tick_encounter(boss, clock[0])
        clock[0] += 4.1
    assert sum(e.type == npc(16441) for e in game.enemies.values()) == 5


def test_all_guard_specials_have_valid_targets_shapes_and_damage(clock):
    game, boss, (hero,) = encounter(1)
    for kind, data in game.guards.items():
        if not (key := data.get("special")):
            continue
        game.enemies.clear()
        game.ground_effects.clear()
        hero.active_effects.clear()
        hero.dots.clear()
        hero.hp, hero.x, hero.z = 4000, 0, 0
        unit = game._spawn_locked(kind, 0, 3, clock[0])
        unit.alerted, unit.target_id = True, hero.id
        unit.special_attack_at = 0
        if key == "nx_mend":
            ally = game._spawn_locked(npc(16022), 2, 4, clock[0])
            ally.hp = 1
        game._tick_enemy_special_locked(unit, clock[0])
        assert unit.casting and unit.casting["abilityId"] == key
        clock[0] = unit.casting["endAt"]
        if key == "nx_mend":
            game._finish_mend_locked(unit)
            assert ally.hp > 1
        else:
            assert game.ground_effects and all(w["sourceId"] == unit.id for w in game.ground_effects)
            game._resolve_warnings_locked(clock[0])
            assert hero.hp < 4000


def test_fear_marker_does_not_apply_to_mind_control(clock):
    game, boss, (hero,) = encounter(15)
    game._status(hero, boss, "boss_nx_chains", 3, clock[0])
    assert not game._player_dict(hero, clock[0])["feared"]
    before = hero.z
    game._control_movement_locked(hero, clock[0], .1)
    assert hero.z > before
    game._status(hero, boss, "nx_fear", 2, clock[0])
    assert game._player_dict(hero, clock[0])["feared"]
    before = hero.z
    game._control_movement_locked(hero, clock[0], .1)
    assert hero.z < before


def test_spider_guard_fear_cleansed_by_ally_and_dot_removed(clock):
    game, boss, (hero, ally) = encounter(1, "warrior", "priest")
    game._status(hero, boss, "nx_fear", 3, clock[0])
    game._dot(hero, boss, "nx_poison", 8, "nature", 2, 8, clock[0])
    assert game._counter(hero, clock[0]) is None
    game._use_counter_locked(ally, clock[0], game._counter(ally, clock[0]))
    assert not tactics.active(hero, "nx_fear", clock[0])
    game._use_counter_locked(hero, clock[0], game._counter(hero, clock[0]))
    assert not hero.dots


def test_gargoyle_heal_interrupt_and_ghost_portal_cleanup(clock):
    game, (hero,) = party("hunter")
    game._preview_locked(4)
    game.enemies.clear()
    game._spawn_pack_locked(2, clock[0])
    gargoyle = find(game, npc(16168))
    gargoyle.alerted, gargoyle.hp = True, 1
    game._tick_guard(gargoyle, None, clock[0], .1)
    assert gargoyle.casting["abilityId"] == "nx_stone"
    game._interrupt_enemy_locked(gargoyle)
    game._tick_guard(gargoyle, None, clock[0]+7, .1)
    assert not gargoyle.casting and gargoyle.hp == 1
    game._preview_locked(8)
    shade = find(game, npc(16164))
    game._tick_guard(shade, None, clock[0], .1)
    game._tick_guard(shade, None, clock[0]+3, .1)
    assert find(game, npc(16419)) and find(game, npc(16420))
    kill(game, hero, shade)
    assert all(e.type not in (npc(16419), npc(16420)) for e in game.enemies.values())


def test_bot_makes_it_to_cover_in_time_for_frost_breath(clock):
    game, boss, (hero, bot) = encounter(14, "hunter", "mage")
    bot.is_bot, bot.x, bot.z = True, 0, 0
    game._start_enemy_cast_locked(boss, hero, "boss_nx_breath", clock[0])
    for _ in range(46):
        clock[0] += .1
        game._tick_players_locked(clock[0], .1)
        game._resolve_warnings_locked(clock[0])
    assert hero.dead and not bot.dead
    assert game._line_of_sight_blocked_locked(boss.x, boss.z, bot.x, bot.z)
