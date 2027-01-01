"""Private hit history survives log rollover and ends with the actual lethal hit."""
import time

import pytest

from app import battleground, tactics
from app.game import Game
from app.pvp_game import PvPGame
from app.raid import RaidGame
from app.spire import SpireGame


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])
    return now


def match(kind=Game, arena="skyreach"):
    game = kind()
    victim, healer = game.add_player_locked(), game.add_player_locked()
    victim.class_id, healer.class_id = "deathknight", "priest"
    if kind is PvPGame:
        if arena in ("suncrest", "emberfall"):
            game._select_mode_locked(victim, "battleground")
        game._choose_arena_locked(arena)
        victim.team = healer.team = "blue"
        attacker = game.add_player_locked()
        attacker.team, attacker.class_id = "red", "hunter"
    for player in game.players.values():
        if kind is not Game:
            game._equip_kit_locked(player)
        player.ready = True
    game._start_match_locked()
    assert game.match_state == "running"
    if kind is PvPGame:
        game.gates_open_at = time.monotonic()
        attacker.stats["critChance"] = 0
    else:
        game.map_objects.clear()
        attacker = next(iter(game.enemies.values()))
    return game, victim, healer, attacker


def recap(game, victim):
    return game._snapshot_locked(victim.id, include_static=False).get("deathRecap")


def test_final_five_seconds_are_private_and_frozen_even_after_event_rollover(clock):
    game, victim, ally, source = match()
    game._enemy_auto_attack_locked(source, victim, clock[0])
    clock[0] += .01
    game._enemy_auto_attack_locked(source, victim, clock[0])
    assert not recap(game, victim)
    original_name = source.name
    source.name = "Renamed"
    for _ in range(120):
        game._emit_locked(dict(type="status", sourceId=ally.id))
    clock[0] += 5
    game._enemy_auto_attack_locked(source, victim, clock[0])
    victim.hp = .1
    game._enemy_auto_attack_locked(source, victim, clock[0])
    entries = recap(game, victim)
    assert victim.dead and [e["secondsAgo"] for e in entries] == [5, 0, 0]
    assert [e["killingBlow"] for e in entries] == [False, False, True]
    assert [e["sourceName"] for e in entries] == [original_name, "Renamed", "Renamed"]
    assert all(e["abilityName"] == "Auto Attack" and e["sourceId"] == source.id for e in entries)
    assert entries[-1]["amount"] == game.events[-1]["amount"]
    assert "deathRecap" not in game._broadcast_locked()
    assert "deathRecap" not in game._snapshot_locked(ally.id)["players"][victim.id]
    assert not recap(game, ally)
    clock[0] += 60
    game.events.clear()
    assert recap(game, victim) == entries
    game.enemies.clear()
    game._start_wave_locked(2)
    assert not victim.dead and not recap(game, victim) and victim.death_recap.frozen is None


def test_wave_hazard_and_dot_from_despawned_caster(clock):
    game, victim, _, source = match()
    game._warn_locked("arena", "arena_lava", [dict(x=victim.x, z=victim.z)], 1, clock[0])
    clock[0] += 3
    game._resolve_warnings_locked(clock[0])
    game._apply_curse_locked(victim, dict(sourceId=source.id, abilityId="enemy_withering_curse", damage=25), clock[0])
    game.enemies.pop(source.id)
    victim.hp = 1
    clock[0] += 1.5
    game._tick_player_dots_locked(victim, clock[0])
    hazard, curse = recap(game, victim)
    assert hazard["sourceName"] == "Environment" and hazard["abilityName"] == "Lava fissure"
    assert hazard["secondsAgo"] == 1.5 and not hazard["killingBlow"]
    assert curse["sourceName"] == source.name and curse["abilityName"] == "Withering Curse"
    assert curse["killingBlow"] and curse["school"] == "shadow"


@pytest.mark.parametrize("kind", [RaidGame, SpireGame])
def test_raid_death_survives_wipe_and_resets_on_retry(kind, clock):
    game, victim, _, enemy = match(kind)
    victim.hp = .1
    game._enemy_auto_attack_locked(enemy, victim, clock[0])
    hit, = recap(game, victim)
    assert hit["sourceName"] == enemy.name and hit["killingBlow"]
    game._enter_locked(1, retry=True)
    assert not victim.dead and victim.death_recap.frozen is None


@pytest.mark.parametrize("kind", [Game, PvPGame])
def test_pact_self_damage_resurrection_and_fresh_second_death(kind, clock):
    game, victim, priest, attacker = match(kind)
    priest.x, priest.z = victim.x, victim.z
    victim.hp = 1
    debt = dict(abilityId=tactics.PACT, ticks=1, nextTick=clock[0], amount=10)
    victim.dots.append(debt)
    tactics.debt_tick(game, victim, debt, clock[0], kind is PvPGame)
    hit, = recap(game, victim)
    assert hit["abilityId"] == tactics.PACT and hit["sourceId"] == victim.id and hit["killingBlow"]
    if kind is PvPGame:
        game._finish_cast_locked(priest, "priest_resurrection", victim.id, None, False)
    else:
        game._finish_cast_locked(priest, "priest_resurrection", victim.id)
    assert not victim.dead and not recap(game, victim)
    victim.hp = .1
    if kind is PvPGame:
        game._fall_damage_locked(victim, clock[0], 10)
    else:
        game._enemy_auto_attack_locked(attacker, victim, clock[0])
    killing_blow, = recap(game, victim)
    assert killing_blow["abilityId"] == ("fall_damage" if kind is PvPGame else "auto_attack")
    assert killing_blow["killingBlow"]


@pytest.mark.parametrize("arena", ["skyreach", "emberfall", "suncrest"])
def test_pvp_absorption_pet_attribution_and_graveyard_respawn(arena, clock):
    game, victim, ally, hunter = match(PvPGame, arena)
    victim.shield = 100
    game._damage_locked(hunter, victim, 10, "physical", "auto_attack")
    victim.shield = 0
    game._damage_locked(hunter, victim, 10, "physical", "hunter_quick_shot")
    assert not recap(game, victim)
    tactics.summon(game, hunter, "hunter_call_wolf", clock[0], True)
    wolf, = hunter.battle.summons
    clock[0] += .75
    game._damage_locked(hunter, victim, 99999, "physical", wolf.ability, pet=wolf)
    shot, bite = recap(game, victim)
    assert shot["abilityName"] == game.abilities["hunter_quick_shot"]["name"]
    assert shot["secondsAgo"] == .75 and not shot["killingBlow"]
    assert bite["sourceName"] == f"Wolf ({hunter.name})" and bite["sourceId"] == hunter.id
    assert bite["abilityId"] == wolf.ability and bite["killingBlow"]
    assert not recap(game, hunter) and not recap(game, ally)
    if game.bg:
        clock[0] += battleground.WAVE
        game.bg._tick_revivals(game, clock[0])
        assert not victim.dead and victim.death_recap.frozen is None


def test_wave_mirror_attacks_reach_the_wave_players_private_recap(clock):
    game, victim, _, _ = match()
    game.enemies.clear()
    game._start_wave_locked(6)
    mirror = next(iter(game.enemies.values()))
    game.duel._damage_locked(mirror, victim, 99999, "physical", "auto_attack")
    hit, = recap(game, victim)
    assert hit["sourceName"] == mirror.name and hit["sourceId"] == mirror.id
    assert hit["killingBlow"]
