import time

import pytest

from app.game import Game
from app.pvp_game import PvPGame


def setup(hero, pvp=False):
    game = PvPGame() if pvp else Game()
    game.match_state = "running"
    player = game.add_player_locked()
    player.spectator = False
    player.class_id = hero
    player.stats = dict(game.classes[hero]["baseStats"], critChance=0)
    player.hp = player.stats["maxHealth"] - 20
    if pvp:
        target = game.add_player_locked()
        player.team, target.team = "blue", "red"
        target.class_id, target.spectator = "warrior", False
        target.stats = dict(game.classes["warrior"]["baseStats"])
    else:
        game.wave.update(number=1, state="active")
        target = game.spawn_enemy_locked("goblin", {"x": 1, "z": 0})
    target.hp = 500
    target.x, target.z = 1, 0
    player.x = player.z = 0
    player.target_id = target.id

    def cast(name):
        player.resource = 100
        player.global_cooldown_until = 0
        ability = hero + "_" + name
        args = (player, ability, player.id if game.abilities[ability]["targetType"] == "self" else target.id)
        if pvp:
            game._finish_cast_locked(*args, None, False)
        else:
            game._finish_cast_locked(*args)
        assert hero + "_" + name in player.cooldowns
    return game, player, target, cast


@pytest.mark.parametrize("pvp", [False, True])
def test_exclusive_demons_and_harvest(pvp):
    from app.dark_classes import tick_demon
    game, player, victim, cast = setup("warlock", pvp)
    cast("summon_imp")
    assert player.bond.pet == "imp"
    tick_demon(game, player, time.monotonic()+1, pvp)
    assert victim.hp < 500
    cast("summon_warden")
    assert player.bond.pet == "warden" and player.bond.mitigate(10) == 9
    victim.x = 5.2
    hp = victim.hp
    tick_demon(game, player, time.monotonic()+3, pvp)
    assert victim.hp == hp
    cast("corruption")
    cast("immolate")
    assert len(victim.dots) == 2
    victim.dots.append(dict(victim.dots[0], sourceId="another"))
    cast("soul_harvest")
    assert len(victim.dots) == 1 and victim.dots[0]["sourceId"] == "another"

    victim.casting = {"abilityId": "enemy_swing"}
    cast("fear")
    assert victim.casting is None and victim.fear_until > time.monotonic()
    if pvp:
        game._tick_player_locked(victim, time.monotonic(), .05)
    else:
        game._tick_enemies_locked(time.monotonic(), .05)
    assert victim.x > 5.2


@pytest.mark.parametrize("pvp", [False, True])
def test_divine_storm_uses_real_damage_for_self_heal_and_keeps_ally_heal(pvp):
    game, caster, victim, cast = setup("paladin", pvp)
    ally = game.add_player_locked()
    ally.class_id, ally.spectator = "mage", False
    ally.stats = dict(game.classes["mage"]["baseStats"])
    ally.hp, ally.x, ally.z = 20, 1, 0
    if pvp:
        ally.team = caster.team
        other = game.add_player_locked()
        other.team, other.spectator = victim.team, False
        other.stats = dict(victim.stats)
        other.x, other.z = 1, 1
        victim.shield = 4
    else:
        other = game.spawn_enemy_locked("goblin", {"x": 1, "z": 1})
    other.hp = 2
    hp = caster.hp
    cast("divine_storm")
    assert victim.hp < 500 and other.hp == 0
    assert caster.hp - hp == pytest.approx(.10 * (500 - victim.hp + 2))
    assert ally.hp > 20
    assert caster.healing_done == pytest.approx(caster.hp - hp + ally.hp - 20)


@pytest.mark.parametrize("pvp", [False, True])
def test_divine_storm_without_damage_does_not_heal_caster(pvp):
    game, caster, victim, cast = setup("paladin", pvp)
    victim.x = 10
    hp = caster.hp
    cast("divine_storm")
    assert caster.hp == hp and caster.healing_done == 0


@pytest.mark.parametrize("pvp", [False, True])
def test_death_grip_and_presence_auto_hits(pvp):
    game, player, victim, cast = setup("deathknight", pvp)
    victim.x = 6
    victim.casting = {"abilityId": "enemy_swing"}
    cast("death_grip")
    assert victim.x == pytest.approx(1.45) and not victim.casting
    assert not player.bond.buffs(player.id)
    cast("blood_presence")
    hp = player.hp
    def swing():
        player.auto_attack_at = 0
        if pvp:
            game._tick_player_locked(player, time.monotonic(), .05)
        else:
            game._tick_players_locked(time.monotonic(), .05)
    before = victim.hp
    swing()
    assert player.hp - hp == pytest.approx(.02 * (before - victim.hp))
    hp, before = player.hp, victim.hp
    cast("rune_strike")
    assert player.hp - hp == pytest.approx(.02 * (before - victim.hp))
    assert player.hp > hp
    hp = player.hp
    cast("plague_presence")
    before = victim.hp
    swing()
    damage = before - victim.hp
    assert player.hp == hp and damage > 0
    tick = game._tick_periodics_locked if pvp else game._tick_dots_locked
    now = time.monotonic()
    for i in range(1, 4):
        tick(victim, now+i*1.05)
    assert before - victim.hp == pytest.approx(1.3 * damage)
    previous = player.stats.copy()
    cast("frost_presence")
    assert [b["abilityId"] for b in player.bond.buffs(player.id)] == ["deathknight_frost_presence"]
    swing()
    assert not victim.dots and player.hp == hp and player.bond.mitigate(100) == 100
    assert player.stats["armor"] > previous["armor"] * 2
    assert player.stats["attackPower"] < previous["attackPower"] / 2
    player.cooldowns.clear()
    cast("blood_presence")
    assert player.bond.presence == "blood"
    assert player.stats == pytest.approx(previous)


@pytest.mark.parametrize("pvp", [False, True])
@pytest.mark.parametrize("hits", [0, 1, 4])
def test_siphon_channel(pvp, hits):
    game, caster, victim, _ = setup("warlock", pvp)
    ability = "warlock_siphon_life"
    caster.abilities = [ability]
    caster.ability_slots = {ability: 8}
    caster.resource = 100
    caster.auto_attack_at = float("inf")
    if pvp:
        game._cast_locked(caster, 8, None)
    else:
        game._cast_ability_locked(caster, 8)
    cast = caster.casting
    assert cast and ability in caster.cooldowns and victim.hp == 500
    start, interval = cast["startAt"], cast["interval"]
    def hit():
        if pvp:
            game._damage_locked(victim, caster, 1, "physical", "test")
        else:
            game._damage_player_locked(caster, 1)
    caster.shield = 10
    hit()
    assert cast["pulses"] == 4
    caster.shield = 0
    for _ in range(hits):
        hit()
    assert victim.hp == 500
    assert cast["endAt"] == pytest.approx(start + (4-hits)*interval, abs=.001)
    for i in range(1, 6):
        before, hp = victim.hp, caster.hp
        now = start + i*interval + .001
        if pvp:
            game._tick_player_locked(caster, now, .05)
        else:
            game._tick_players_locked(now, .05)
        assert (victim.hp < before) == (i <= 4-hits)
        assert caster.hp - hp == pytest.approx((before - victim.hp)*.6)
    assert not caster.casting


@pytest.mark.parametrize("pvp", [False, True])
@pytest.mark.parametrize("kind", ["imp", "warden"])
def test_demon_follow_and_target_priority(pvp, kind):
    from app.dark_classes import tick_demon
    game, player, victim, cast = setup("warlock", pvp)
    cast("summon_" + kind)
    other = game.add_player_locked() if pvp else game.spawn_enemy_locked("goblin")
    if pvp:
        other.spectator, other.team = False, victim.team
        other.stats = victim.stats.copy()
    other.x, other.z, other.hp = .3, 0, 500
    now = time.monotonic()+1
    tick_demon(game, player, now, pvp)
    assert victim.hp < 500 and other.hp == 500
    victim.z = 30
    tick_demon(game, player, now+3, pvp)
    assert other.hp == 500
    player.target_id = None
    tick_demon(game, player, now+4, pvp)
    assert other.hp < 500 and not player.target_id
    player.z = -10
    d = player.bond.demon
    before = game._distance(d, player)
    tick_demon(game, player, now+4.05, pvp)
    assert before-.51 < game._distance(d, player) < before


def test_wave_leader_resets_on_change():
    game, player, victim, _ = setup("warlock")
    other = game.add_player_locked()
    other.spectator = False
    for wave, winner in enumerate([player, player, other], 1):
        game.enemies.clear()
        game._start_wave_locked(wave)
        winner.wave_damage = 100
        for enemy in game.enemies.values():
            enemy.hp *= .45
        game._check_wave_leader_locked()
        game._check_wave_leader_locked()
        assert game._leader_id == winner.id
        assert game._leader_streak == (2 if wave == 2 else 1)
