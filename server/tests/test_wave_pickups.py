"""Ground pickups use server positions, the wave clock and the actual combat paths."""

import time

import pytest

from app.game import Game
from app.pvp_game import PvPGame
from app.raid import RaidGame


@pytest.fixture
def fight(monkeypatch):
    clock = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: clock[0])
    game = Game()
    hero = game.add_player_locked()
    hero.class_id = "mage"
    monkeypatch.setattr(game.pickups.rng, "random", lambda: 1.)
    game._start_match_locked()
    game.map_objects.clear()
    hero.x = hero.z = hero.stats["critChance"] = 0
    hero.auto_attack_at = float("inf")

    def advance(seconds):
        clock[0] += seconds
        game.pickups.tick(game, clock[0])
        return clock[0]

    return game, hero, advance


async def spawn(game, kind, x=0, z=0):
    result = await game.debug_action("spawn_pickup", {"kind": kind, "x": x, "z": z})
    assert result["ok"]


def target(game, x):
    enemy = game.spawn_enemy_locked("goblin", {"x": x, "z": 0})
    enemy.armor = 0
    enemy.hp = enemy.max_health = 1000
    return enemy


@pytest.mark.parametrize("number", [1, 3, 4, 5, 6, 9, 15, 21])
def test_natural_drop_only_on_first_three_kills_in_eligible_waves(fight, monkeypatch, number):
    game, _, advance = fight
    monkeypatch.setattr(game.pickups.rng, "random", lambda: .33)
    monkeypatch.setattr(game.pickups.rng, "randint", lambda low, high: high)
    game.enemies.clear()
    game._start_wave_locked(number)
    if number in (5, 6, 9, 15):
        assert not game.pickups.kills_left
        return
    enemies = list(game.enemies.values())
    trigger = min(3, len(enemies) - 1)
    for i, enemy in enumerate(enemies, start=1):
        game._kill_enemy_locked(enemy.id)
        assert len(game.pickups.drops) == int(i >= trigger)
    drop, = game.pickups.drops
    assert (drop.x, drop.z) == (enemies[trigger - 1].x, enemies[trigger - 1].z)
    advance(25)
    assert not game.pickups.drops


def test_random_roll_and_no_consecutive_drops(fight, monkeypatch):
    game, _, _ = fight
    for wave, roll, eligible in [(1, 1 / 3, False), (2, 0., True), (3, 0., False), (4, 0., True)]:
        monkeypatch.setattr(game.pickups.rng, "random", lambda: roll)
        monkeypatch.setattr(game.pickups.rng, "randint", lambda low, high: low)
        game.enemies.clear()
        game._start_wave_locked(wave)
        before = len(game.pickups.drops)
        game._kill_enemy_locked(next(iter(game.enemies)))
        assert len(game.pickups.drops) == before + int(eligible)


@pytest.mark.asyncio
@pytest.mark.parametrize("role", ["dead", "spectator", "disconnected", "bot", "alive"])
async def test_pickup_delay_radius_and_nearest_living_human(fight, role):
    game, hero, advance = fight
    await spawn(game, "fury")
    drop, = game._snapshot_locked(hero.id)["wave"]["pickups"]
    assert drop["id"] and drop["kind"] == "fury" and drop["remaining"] == 25
    assert drop["x"] == drop["z"] == 0
    advance(.44)
    assert game.pickups.drops and not hero.wave_buffs
    hero.x = 1.41
    advance(.02)
    assert game.pickups.drops and not hero.wave_buffs
    hero.x = 1.39
    other = game.add_player_locked(bot=role == "bot")
    other.x = other.z = 0
    other.spectator = role == "spectator"
    other.dead = role == "dead"
    other.disconnected_at = time.monotonic() if role == "disconnected" else None
    advance(.05)
    winner, loser = (other, hero) if role == "alive" else (hero, other)
    assert "fury" in winner.wave_buffs and not loser.wave_buffs and not game.pickups.drops


@pytest.mark.asyncio
async def test_unclaimed_pickups_persist_into_break_and_expire_on_ground(fight):
    game, hero, advance = fight
    await spawn(game, "haste")
    await spawn(game, "fury", x=8)
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    assert game.wave["state"] == "break"
    advance(.5)
    assert "haste" in hero.wave_buffs
    advance(24.4)
    drop, = game._snapshot_locked(hero.id)["wave"]["pickups"]
    assert drop["kind"] == "fury" and drop["remaining"] == pytest.approx(.1)
    advance(.2)
    hero.x = 8
    await game.tick()
    assert not game.pickups.drops and not hero.wave_buffs


@pytest.mark.asyncio
async def test_game_tick_checks_cover_and_clears_buffs_on_death(fight):
    game, hero, advance = fight
    await spawn(game, "aegis", x=1.2)
    game.map_objects.append(dict(x=.6, z=0, radius=.3, blocksSight=True))
    advance(.5)
    assert not hero.wave_buffs and game.pickups.drops
    game.map_objects.clear()
    await game.tick()
    assert "aegis" in hero.wave_buffs and not game.pickups.drops
    hero.dead = True
    advance(.1)
    assert not hero.wave_buffs


@pytest.mark.asyncio
async def test_haste_and_fury_stack_refresh_once_and_expire_independently(fight):
    game, hero, advance = fight
    enemy = target(game, 8)
    await spawn(game, "haste")
    await spawn(game, "fury")
    advance(.5)
    buffs = game._snapshot_locked(hero.id)["players"][hero.id]["waveBuffs"]
    assert {(b["kind"], b["duration"], b["remaining"]) for b in buffs} == {("haste", 10, 10), ("fury", 5, 5)}
    advance(2)
    await spawn(game, "fury")
    advance(.5)
    hero.input = {"right": True}
    speed = hero.stats["moveSpeed"]
    for seconds, multiplier, damage in [(3, 5, 40), (2.1, 5, 10), (2.5, 1, 10)]:
        now = advance(seconds)
        x, hp = hero.x, enemy.hp
        game._tick_players_locked(now, .05)
        assert hero.x - x == pytest.approx(speed * multiplier * .05)
        game._damage_enemy_locked(hero, enemy, 10, "fire", 1, "mage_fireball")
        assert hp - enemy.hp == pytest.approx(damage)
    assert not game._snapshot_locked(hero.id)["players"][hero.id].get("waveBuffs")


@pytest.mark.asyncio
async def test_aegis_prevents_hits_and_curse_ticks_before_shields(fight):
    game, hero, advance = fight
    await spawn(game, "aegis")
    now = advance(.5)
    before = hero.hp
    hero.shield, hero.shield_until = 5, now + 20
    hero.dots.append(dict(sourceId="arena", abilityId="enemy_withering_curse", school="shadow",
                          amount=30, nextTick=now, endAt=now + 15, tickInterval=1))
    game._tick_player_dots_locked(hero, now)
    assert game._incoming_hit_locked(hero, 30, now, heavy=True) == 0
    assert hero.hp == before and hero.shield == 5 and not hero.recent_hits
    game._tick_player_dots_locked(hero, advance(10))
    assert hero.hp < before and not hero.shield


@pytest.mark.asyncio
async def test_renewal_heals_ten_times_and_never_overheals(fight):
    game, hero, advance = fight
    hero.stats["maxHealth"], hero.hp = 1000, 100
    await spawn(game, "renewal")
    advance(.5)
    assert hero.hp == 160
    for tick in range(2, 11):
        advance(1)
        assert hero.hp == pytest.approx(100 + 60 * tick)
    advance(1)
    assert hero.hp == 700 and hero.healing_done == 600 and "renewal" not in hero.wave_buffs
    hero.hp = 995
    await spawn(game, "renewal")
    advance(.5)
    advance(1)
    assert hero.hp == 1000 and hero.healing_done == 605


@pytest.mark.asyncio
async def test_frost_only_slows_enemies_in_the_moving_radius(fight):
    game, hero, advance = fight
    near, far = target(game, 6.99), target(game, -7.01)
    await spawn(game, "frost")
    advance(.5)
    now = advance(1)
    for enemy, factor in [(near, .4), (far, 1)]:
        x = enemy.x
        game._advance_enemy_locked(enemy, 0, 0, now, .05)
        assert abs(enemy.x - x) == pytest.approx(enemy.move_speed * factor * .05)
    hero.x = -3
    now = advance(1)
    assert far.slow_percent == pytest.approx(.6) and far.slow_until > now
    now = advance(11)
    assert near.slow_until <= now and far.slow_until <= now


@pytest.mark.asyncio
@pytest.mark.parametrize("gap", [7.99, 8.01])
async def test_storm_follows_each_previous_hit_and_stops_after_two_jumps(fight, gap):
    game, hero, advance = fight
    game.enemies.clear()
    first, second, third, fourth = [target(game, x) for x in (1, 8, 8 + gap, 19)]
    await spawn(game, "storm")
    advance(.5)
    game._damage_enemy_locked(hero, first, 20, "fire", 1, "mage_fireball")
    assert first.hp == 980 and second.hp == 987 and fourth.hp == 1000
    assert third.hp == pytest.approx(1000 - (20 * .65 ** 2 if gap < 8 else 0))
    bolts = [(e["chainFromId"], e["targetId"]) for e in game.events if e["type"] == "wave_bolt"]
    assert bolts == [(first.id, second.id)] + ([(second.id, third.id)] if gap < 8 else [])
    before = second.hp
    advance(.6)
    game._damage_enemy_locked(hero, first, 20, "fire", 1, "mage_fireball")
    assert second.hp == before
    advance(.1)
    game._damage_enemy_locked(hero, first, 20, "fire", 1, "mage_fireball")
    assert second.hp < before
    before = second.hp
    advance(9.4)
    game._damage_enemy_locked(hero, first, 20, "fire", 1, "mage_fireball")
    assert second.hp == before


@pytest.mark.asyncio
async def test_storm_chains_from_killing_blow_and_applies_fury_only_once(fight):
    game, hero, advance = fight
    game.enemies.clear()
    first, second, third = [target(game, x) for x in (1, 7, 14)]
    first.hp = 1
    await spawn(game, "fury")
    await spawn(game, "storm")
    advance(.5)
    game._damage_enemy_locked(hero, first, 20, "fire", 1, "mage_fireball")
    assert first.id not in game.enemies and hero.kills == 1
    assert second.hp == pytest.approx(1000 - 20 * 4 * .65)
    assert third.hp == pytest.approx(1000 - 20 * 4 * .65 ** 2)


@pytest.mark.asyncio
async def test_existing_buffs_work_in_mirror_wave_without_copying_to_opponent(fight):
    game, hero, advance = fight
    for kind in ("fury", "aegis", "haste"):
        await spawn(game, kind)
    now = advance(.5)
    game.enemies.clear()
    game._start_wave_locked(6)
    mirror, = game.enemies.values()
    assert not mirror.wave_buffs
    before = hero.hp
    game.duel._damage_locked(mirror, hero, 10, "fire", "mage_fireball")
    assert hero.hp == before
    hero.input = {"right": True}
    game._tick_players_locked(now, .05)
    assert hero.x == pytest.approx(hero.stats["moveSpeed"] * 5 * .05)
    hp = mirror.hp
    game.duel._damage_locked(hero, mirror, 10, "fire", "mage_fireball")
    empowered = hp - mirror.hp
    advance(10)
    hp = mirror.hp
    game.duel._damage_locked(hero, mirror, 10, "fire", "mage_fireball")
    assert empowered == pytest.approx(4 * (hp - mirror.hp)) and empowered > 0
    game.duel._damage_locked(mirror, hero, 10, "fire", "mage_fireball")
    assert hero.hp < before


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [RaidGame, PvPGame])
async def test_pickups_are_unavailable_outside_waves(kind):
    game = kind()
    await game.debug_action("spawn_pickup", {"kind": "fury", "x": 0, "z": 0})
    assert not getattr(game, "pickups", None) or not game.pickups.drops
