import asyncio
import time

import pytest

from app import emberfall, emberfall_bots, tactics
from app.game import Game
from app.pvp_game import PvPGame
from app.reconnect import RECONNECT_SECONDS


def send(game, player, action, **data):
    asyncio.run(game.handle_message(player.id, {"type": action, **data}))


def setup(side="blue", hero="mage"):
    game = PvPGame()
    player = game.add_player_locked()
    send(game, player, "select_mode", mode="battleground")
    send(game, player, "select_team", team=side)
    send(game, player, "select_class", classId=hero)
    send(game, player, "quick_build")
    return game, player


def match(hero="mage", extra=False):
    game, blue = setup(hero=hero)
    for team in (["red", "blue"] if extra else ["red"]):
        teammate = game.add_player_locked()
        send(game, teammate, "select_team", team=team)
        send(game, teammate, "select_class", classId="priest")
        send(game, teammate, "quick_build")
    for p in game.players.values():
        send(game, p, "ready", ready=True)
    game._start_match_locked()
    game.gates_open_at = time.monotonic()
    return game, *game.players.values()


def place(player, point):
    player.x, player.y, player.z = point.x, point.y, point.z


def take(game, player, side):
    place(player, game.bg.flags[side])
    send(game, player, "interact_flag", team=side)


def saddle(game, player):
    send(game, player, "toggle_mount")
    cast = player.casting
    assert cast["abilityId"] == emberfall.WARHORSE
    assert cast["duration"] == cast["endAt"] - cast["startAt"] == 2
    game._tick_player_locked(player, cast["endAt"] - .001, .05)
    assert not player.mounted
    game._tick_player_locked(player, cast["endAt"], .05)
    assert player.mounted and not player.casting


def test_mount_cast_and_cancel_and_actual_stride(monkeypatch):
    game, blue, red = match()
    now = time.monotonic()
    monkeypatch.setattr(time, "monotonic", lambda: now)
    blue.stats["castSpeed"] = 1.5
    send(game, blue, "toggle_mount")
    send(game, blue, "toggle_mount")
    assert not blue.casting and not blue.mounted
    send(game, blue, "toggle_mount")
    send(game, blue, "input", movement={"down": True})
    assert not blue.casting
    send(game, blue, "toggle_mount")
    assert not blue.casting
    send(game, blue, "input", movement={})
    send(game, blue, "toggle_mount")
    send(game, blue, "jump")
    assert not blue.casting
    now += 1
    saddle(game, blue)
    now += 2
    view = game._snapshot_locked(red.id)["players"][blue.id]
    assert view["mounted"] and view["stats"]["moveSpeed"] == 10
    send(game, blue, "input", movement={"down": True})
    z = blue.z
    game._tick_player_locked(blue, now, .1)
    assert z - blue.z == pytest.approx(1)
    blue.slow_until, blue.slow_percent = now + 5, .25
    game._tick_player_locked(blue, now, .1)
    assert z - blue.z == pytest.approx(1.75)
    send(game, blue, "toggle_mount")
    assert not blue.mounted
    game._tick_player_locked(blue, now, .1)
    assert z - blue.z == pytest.approx(2.125)


@pytest.mark.parametrize("during_cast", [True, False])
def test_flag_prevents_mount_and_dismounts_immediately(during_cast):
    game, blue, red = match()
    if during_cast:
        send(game, blue, "toggle_mount")
        assert blue.casting
    else:
        saddle(game, blue)
    take(game, blue, "red")
    assert game.bg.carried(blue) and not blue.mounted and not blue.casting
    send(game, blue, "toggle_mount")
    assert not blue.casting and not blue.mounted and game.events[-1]["status"] == "flag"
    send(game, blue, "cancel_buff", abilityId="emberfall_flag_red")
    saddle(game, blue)
    game._eliminate_locked(blue, red)
    assert not blue.mounted
    send(game, blue, "toggle_mount")
    assert not blue.casting


def test_warhorse_breaks_on_cumulative_unabsorbed_damage_and_resets_per_ride():
    game, blue, red = match()
    saddle(game, blue)
    threshold = blue.stats["maxHealth"] * .20
    red.stats["critChance"] = 0
    blue.shield = threshold
    def hit(amount, periodic=False):
        raw = amount * (1 + blue.stats["resistance"]/100) / game.damage_multiplier
        game._damage_locked(red, blue, raw, "magic", "priest_smite", periodic=periodic)
    hit(threshold)
    assert blue.mount_health == pytest.approx(threshold)
    hit(threshold * .6)
    assert blue.mount_health == pytest.approx(threshold * .4)
    blue.hp = blue.stats["maxHealth"]
    hit(threshold * .41, periodic=True)
    assert not blue.mounted and any(e["type"] == "dismount" for e in game.events)
    saddle(game, blue)
    assert blue.mount_health == pytest.approx(threshold)
    hit(threshold * 1.1)
    assert not blue.mounted


def test_abilities_dismount_and_auto_attacks_wait_for_dismount():
    game, blue, red = match()
    saddle(game, blue)
    place(red, blue)
    red.z -= 1
    blue.auto_attack_at, blue.target_id = 0, red.id
    game._tick_player_locked(blue, time.monotonic(), .05)
    assert blue.mounted and red.hp == red.stats["maxHealth"]
    send(game, blue, "cast_ability", abilitySlot=blue.ability_slots["mage_fireball"])
    assert not blue.mounted and blue.casting["abilityId"] == "mage_fireball"


def test_silence_prevents_mount():
    game, blue, _ = match()
    blue.active_effects.append({"abilityId": tactics.SILENCE, "endAt": time.monotonic() + 4})
    send(game, blue, "toggle_mount")
    assert not blue.casting and game.events[-1]["status"] == "silenced"


def test_invalid_execute_keeps_the_rider_mounted():
    game, blue, red = match("warrior")
    saddle(game, blue)
    place(red, blue)
    red.z -= 1
    blue.abilities, blue.ability_slots = ["warrior_execute"], {"warrior_execute": 1}
    blue.resource, blue.target_id = 80, red.id
    send(game, blue, "cast_ability", abilitySlot=1)
    assert blue.mounted and game.events[-1]["status"] == "execute"
    red.hp *= .25
    send(game, blue, "cast_ability", abilitySlot=1)
    assert not blue.mounted and blue.resource < 80


def test_warrior_bot_dismounts_to_start_melee_without_rage(monkeypatch):
    game, blue, red = match("warrior")
    saddle(game, blue)
    place(red, blue)
    red.z -= 1
    blue.is_bot = True
    blue.resource = blue.auto_attack_at = 0
    blue.abilities, blue.ability_slots = ["warrior_execute"], {"warrior_execute": 1}
    monkeypatch.setattr(emberfall_bots, "orders", lambda *args: emberfall_bots.Order(red))
    game._tick_player_locked(blue, time.monotonic(), .05)
    assert not blue.mounted and red.hp < red.stats["maxHealth"]


def test_mount_only_in_battleground_and_not_for_spectators():
    game, blue, red = match()
    spectator = game.add_player_locked()
    send(game, spectator, "toggle_mount")
    assert not spectator.casting and not spectator.mounted
    saddle(game, blue)
    game._restart_lobby_locked()
    assert not blue.mounted
    send(game, blue, "select_mode", mode="teams")
    for player, side in [(blue, "blue"), (red, "red")]:
        send(game, player, "select_team", team=side)
        send(game, player, "ready", ready=True)
    game._start_match_locked()
    assert not game.bg and game.match_state == "running"
    send(game, blue, "toggle_mount")
    assert not blue.casting and not blue.mounted


def test_fill_replaces_bots_keeps_human_slots_and_allows_uneven_groups():
    game, player = setup("red")
    teammate = game.add_player_locked()
    send(game, teammate, "select_team", team="red")
    for size in (5, 10, 5):
        send(game, player, "quick_fill", size=size)
        assert all(p.ready and p.random_class and game._valid_build_locked(p)
                   for p in game.players.values() if p.is_bot)
        assert len(game.players) == size * 2
        assert player.team == teammate.team == "red"
        for side in emberfall.TEAMS:
            members = [p for p in game.players.values() if p.team == side]
            assert len(members) == size and sum(p.bot_role == "healer" for p in members) == size // 5
    send(game, player, "remove_training_bot")
    send(game, player, "add_training_bot", side="enemy", classId="hunter")
    assert len(game.players) == 3 and sum(p.team == "blue" for p in game.players.values()) == 1
    send(game, player, "select_mode", mode="teams")
    assert not player.team and len(game.players) == 2 and game.max_team_size == 3
    assert game.selected_arena != "emberfall"
    send(game, player, "quick_fill", size=5)
    assert len(game.players) == 2


def test_custom_roster_can_exceed_ten_and_smaller_preset_never_removes_humans():
    game, player = setup("red")
    for _ in range(10):
        teammate = game.add_player_locked()
        send(game, teammate, "select_team", team="red")
    send(game, player, "add_training_bot", side="enemy", classId="random")
    send(game, player, "quick_fill", size=10)
    assert game._team_count_locked("red") == 11 and len(game.players) == 12


def test_drop_lock_handoff_return_and_unclaimed_timeout():
    game, blue, red, ally = match(extra=True)
    flag = game.bg.flags["red"]
    send(game, blue, "interact_flag", team="red")
    assert flag.state == "home"  # out of range
    take(game, blue, "red")
    snap = game._snapshot_locked(blue.id)
    assert snap["arena"]["id"] == "emberfall" and snap["battleground"]["scores"]["blue"] == 0
    assert snap["players"][blue.id]["activeEffects"][-1]["abilityId"] == "emberfall_flag_red"
    send(game, red, "cancel_buff", abilityId=flag.buff, targetId=blue.id)
    assert flag.carrier_id == blue.id
    place(blue, game.bg.pickups[0])
    send(game, blue, "cancel_buff", abilityId=flag.buff)
    assert flag.state == "dropped" and not flag.carrier_id and flag.x == blue.x and flag.z == blue.z
    send(game, blue, "cancel_buff", abilityId=emberfall.RECENT_DROP)
    take(game, blue, "red")
    assert flag.state == "dropped" and tactics.active(blue, emberfall.RECENT_DROP, time.monotonic())
    take(game, ally, "red")
    assert flag.carrier_id == ally.id
    game._eliminate_locked(ally, red)
    assert flag.state == "dropped"
    take(game, red, "red")
    assert red.flag_returns == 1 and flag.state == "home" and not flag.carrier_id
    blue.active_effects.clear()
    take(game, blue, "red")
    send(game, blue, "cancel_buff", abilityId=flag.buff)
    game.bg.tick(game, flag.ready_at - .1)
    assert flag.state == "dropped"
    game.bg.tick(game, flag.ready_at)
    assert flag.state == "home" and red.flag_returns == 1


def test_own_flag_required_reset_after_twelve_and_third_capture_wins(monkeypatch):
    game, blue, red = match()
    now = time.monotonic()
    monkeypatch.setattr(time, "monotonic", lambda: now)
    take(game, blue, "red")
    take(game, red, "blue")
    place(blue, game.bg.stands["blue"])
    asyncio.run(game.tick())
    assert game.bg.scores["blue"] == 0
    send(game, red, "cancel_buff", abilityId="emberfall_flag_blue")
    take(game, blue, "blue")
    for expected in (1, 2, 3):
        place(blue, game.bg.stands["blue"])
        asyncio.run(game.tick())
        assert game.bg.scores["blue"] == expected
        if expected < 3:
            now += 11.9
            asyncio.run(game.tick())
            assert all(f.state == "resetting" for f in game.bg.flags.values())
            now += .2
            asyncio.run(game.tick())
            assert all(f.state == "home" for f in game.bg.flags.values())
            take(game, blue, "red")
    assert game.match_state == "victory" and game.winner == "blue"
    summary = game._snapshot_locked()["players"][blue.id]["statsSummary"]
    assert summary["flagCaptures"] == 3 and summary["flagReturns"] == 1 and summary["honor"] > 0
    send(game, blue, "rematch")
    send(game, red, "rematch")
    game._start_match_locked()
    assert game.bg.scores == {"blue": 0, "red": 0} and blue.flag_captures == blue.honor == 0


def test_gate_immunity_disconnect_and_graveyard_wave():
    game, blue, red = match()
    now = time.monotonic()
    game.gates_open_at = now + 5
    take(game, blue, "red")
    assert not game.bg.carried(blue)
    game.gates_open_at = now
    take(game, blue, "red")
    game._cast_locked(blue, blue.ability_slots[tactics.ICE_BLOCK], None)
    assert game.bg.flags["red"].state == "dropped" and blue.shield > 10000
    send(game, blue, "cancel_buff", abilityId=tactics.ICE_BLOCK)
    assert not blue.shield and not blue.stun_until
    game._eliminate_locked(blue, red)
    game._check_winner_locked()
    assert game.match_state == "running" and red.kills == red.honorable_kills == 1
    game.bg.tick(game, now + 29.99)
    assert blue.dead
    game.bg.tick(game, now + 30)
    assert not blue.dead and blue.hp == blue.stats["maxHealth"]
    assert game._distance(blue, emberfall.GRAVES["blue"]) < 3
    take(game, red, "blue")
    asyncio.run(game.remove_player(red.id))
    assert game.bg.flags["blue"].state == "dropped"


@pytest.mark.parametrize("index", range(6))
def test_pickup_positions_effects_cooldowns_and_cancellation(index):
    game, blue, red = match()
    pickup = game.bg.pickups[index]
    key = "emberfall_" + pickup.kind
    speed = blue.stats["moveSpeed"]
    blue.hp = blue.resource = 1
    place(blue, pickup)
    asyncio.run(game.tick())
    now = time.monotonic()
    assert tactics.active(blue, key, now)
    assert pickup.ready_at - now == pytest.approx(emberfall.BONUSES[pickup.kind][1], abs=.2)
    if pickup.kind == "speed":
        assert blue.stats["moveSpeed"] == 2 * speed
    elif pickup.kind == "restoration":
        game._tick_periodics_locked(blue, now + 1.1)
        assert blue.hp == pytest.approx(1 + .1 * blue.stats["maxHealth"]) and blue.resource > 20
    else:
        blue.stats["critChance"] = red.stats["critChance"] = 0
        game._damage_locked(blue, red, 10, "magic", "auto_attack")
        assert blue.damage_dealt == pytest.approx(13 * game.damage_multiplier * 100 / (100 + red.stats["resistance"]))
    send(game, blue, "cancel_buff", abilityId=key)
    assert blue.stats["moveSpeed"] == speed and not tactics.active(blue, key, now) and not blue.hots


@pytest.mark.parametrize("pvp", [False, True])
def test_cancel_only_own_buffs_and_preserve_matching_debuff(pvp):
    if pvp:
        game, player, foe = match()
    else:
        game = Game()
        player, foe = game.add_player_locked(), game.add_player_locked()
        player.class_id, foe.class_id = "mage", "priest"
        game._start_match_locked()
    now = time.monotonic()
    original = player.stats["moveSpeed"]
    tactics.apply_stats(game, foe, player, tactics.KINGS, tactics.KING_STATS, 120, now, pvp)
    assert player.stats["moveSpeed"] > original
    send(game, foe, "cancel_buff", targetId=player.id, abilityId=tactics.KINGS)
    assert player.stats["moveSpeed"] > original
    send(game, player, "cancel_buff", abilityId=tactics.KINGS)
    assert player.stats["moveSpeed"] == pytest.approx(original)
    tactics.grant_frost_shield(game, player, 25, 4, now, pvp)
    tactics.status(game, foe, player, tactics.FROST_SHIELD, 2, now, pvp, "debuff")
    send(game, player, "cancel_buff", abilityId=tactics.FROST_SHIELD)
    send(game, player, "cancel_buff", abilityId=tactics.FROST_SHIELD)
    assert not tactics.frost_shield_active(player, now)
    assert tactics.active(player, tactics.FROST_SHIELD, now, foe.id)["kind"] == "debuff"


@pytest.mark.parametrize("hero,skill", [("mage", "mage_flamestrike"), ("warrior", "warrior_heroic_leap")])
def test_ground_abilities_hit_in_the_tunnel_far_outside_arena_bounds(hero, skill):
    game, caster, victim = match(hero)
    point = game.bg.pickups[0]
    place(caster, point)
    caster.x += 2.5
    caster.resource = caster.stats["maxResource"]
    caster.abilities, caster.ability_slots = [skill], {skill: 1}
    place(victim, point)
    game._cast_locked(caster, 1, {"x": 900, "z": 900})
    assert not caster.cooldowns
    game._cast_locked(caster, 1, {"x": point.x, "z": point.z})
    if hero == "warrior":
        assert caster.charge
        game._tick_player_locked(caster, time.monotonic(), .8)
        assert not caster.charge and game._distance(caster, point) < .3
    else:
        effect = game.ground_effects[0]
        assert effect["y"] == pytest.approx(point.y, abs=.2)
        game._tick_ground_effects_locked(time.monotonic())
    assert victim.hp < victim.stats["maxHealth"]


@pytest.mark.parametrize("hero,skill", [("hunter", "hunter_call_wolf"), ("warlock", "warlock_summon_imp")])
def test_companion_keeps_up_with_rider_and_recovers_after_large_terrain_separation(hero, skill):
    game, owner, enemy = match(hero)
    owner.abilities, owner.ability_slots = [skill], {skill: 1}
    game._cast_locked(owner, 1, None)
    if owner.casting:
        game._tick_player_locked(owner, owner.casting["endAt"], .05)
    pet = owner.bond.demon or owner.battle.summons[0]
    assert game._distance(owner, pet) < 3
    saddle(game, owner)
    start = owner.z
    send(game, owner, "input", movement={"down": True})
    now = time.monotonic() + 2
    for i in range(32):
        game._tick_player_locked(owner, now + i * .05, .05)
        assert game._distance(owner, pet) < 4
    assert start - owner.z == pytest.approx(16)
    send(game, owner, "input", movement={})
    place(owner, game.bg.pickups[0])
    game._tick_player_locked(owner, now + 1.6, .05)
    assert game._distance(owner, pet) < 3 and abs(pet.y - owner.y) < .3
    assert game._snapshot_locked(enemy.id)["players"][owner.id]["occluded"]


def test_rejoin_recovers_seat_but_cannot_restore_dropped_flag_or_revive_after_timeout():
    game, owner, foe, ally = match(extra=True)
    take(game, owner, "red")
    asyncio.run(game.remove_player(owner.id))
    assert game.add_player_locked(owner.reconnect_token) is owner
    assert not game.bg.carried(owner) and game.bg.flags["red"].state == "dropped"
    asyncio.run(game.remove_player(owner.id))
    owner.disconnected_at -= RECONNECT_SECONDS + 1
    asyncio.run(game.tick())
    assert owner.dead and owner.surrendered and game.match_state == "running"
    game.bg.tick(game, time.monotonic() + 35)
    assert owner.dead
    send(game, ally, "surrender")
    assert game.match_state == "victory" and game.winner == foe.team
