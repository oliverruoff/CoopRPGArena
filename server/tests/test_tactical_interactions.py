"""Cross-class interactions requiring more than one combatant or clock step."""
import time

import pytest

from app import tactics
from app.charge import Charge
from app.game import Game
from app.pvp_game import PvPGame


@pytest.fixture
def arena(monkeypatch):
    stamp = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: stamp[0])
    game = PvPGame()
    game.match_state = "running"
    game.selected_arena = "skyreach"

    def add(hero, team="blue"):
        p = game.add_player_locked()
        p.team, p.class_id, p.spectator = team, hero, False
        p.stats = dict(game.classes[hero]["baseStats"], critChance=0)
        p.hp = p.stats["maxHealth"]
        p.z = 0
        p.x = len(game.players) - 1
        p.auto_attack_at = 1000
        return p

    def cast(p, key, target):
        p.resource = p.stats["maxResource"]
        p.global_cooldown_until = 0
        p.ability_slots = {key: 1}
        game._select_target_locked(p, target.id)
        game._cast_locked(p, 1, None)
        if p.casting and key not in tactics.CHANNELS:
            stamp[0] = p.casting["endAt"]
            game._tick_player_locked(p, stamp[0], .05)

    return game, add, cast, stamp


@pytest.mark.parametrize("interrupt", [tactics.SILENCE, tactics.KICK])
@pytest.mark.parametrize("spell", ["mage_fireball", "mage_arcane_missiles", tactics.FLAY])
def test_interrupt_cancels_cast_or_channel_and_locks_instant_skills_for_one_second(arena, interrupt, spell):
    game, add, cast, stamp = arena
    caster = add(game.abilities[interrupt]["classId"])
    foe = add(game.abilities[spell]["classId"], "red")
    instant = tactics.FROST_SHIELD if foe.class_id == "mage" else "priest_barrier"
    foe.ability_slots = {spell: 1, instant: 2}
    foe.resource = foe.stats["maxResource"]
    foe.target_id = caster.id
    game._cast_locked(foe, 1, None)
    assert foe.casting
    stamp[0] += .2
    before = foe.hp, foe.resource
    cast(caster, interrupt, foe)
    assert not foe.casting and not foe.stun_until
    assert tactics.active(foe, interrupt, stamp[0])["endAt"] == stamp[0] + 1
    assert any(e["type"] == "cast_cancelled" and e["status"] == "silenced" and e["abilityId"] == spell
               for e in game.events)
    end = stamp[0] + 1
    stamp[0] = end - .001
    game._cast_locked(foe, 2, None)
    assert game.events[-1]["status"] == "silenced"
    assert (foe.hp, foe.resource) == before and instant not in foe.cooldowns
    stamp[0] = end
    game._cast_locked(foe, 2, None)
    assert instant in foe.cooldowns
    game._tick_player_locked(foe, end + 4, .05)
    assert caster.hp == caster.stats["maxHealth"]


@pytest.mark.parametrize("interrupt", [tactics.SILENCE, tactics.KICK])
def test_idle_target_can_auto_attack_but_only_silence_blocks_new_casts(arena, interrupt):
    game, add, cast, stamp = arena
    caster, foe = add(game.abilities[interrupt]["classId"]), add("mage", "red")
    cast(caster, interrupt, foe)
    assert foe.hp == foe.stats["maxHealth"] and interrupt in caster.cooldowns
    assert tactics.silenced(foe, stamp[0]) == (interrupt == tactics.SILENCE)
    foe.target_id, foe.auto_attack_at = caster.id, 0
    game._tick_player_locked(foe, stamp[0], .05)
    assert caster.hp < caster.stats["maxHealth"]
    foe.resource, foe.ability_slots = 100, {"mage_fireball": 1}
    game._cast_locked(foe, 1, None)
    assert bool(foe.casting) == (interrupt == tactics.KICK)


def test_spell_reflection_returns_silence(arena):
    game, add, cast, stamp = arena
    mage, warrior = add("mage"), add("warrior", "red")
    cast(warrior, tactics.REFLECT, warrior)
    cast(mage, tactics.SILENCE, warrior)
    assert tactics.silenced(mage, stamp[0]) and not tactics.silenced(warrior, stamp[0])


@pytest.mark.parametrize("interrupt", [tactics.SILENCE, tactics.KICK])
@pytest.mark.parametrize("casting", [False, True])
def test_pve_interrupt_removes_warning_and_delays_next_spell_without_spending_its_cooldown(arena, interrupt, casting):
    _, _, _, stamp = arena
    game = Game()
    player = game.add_player_locked()
    player.class_id = game.abilities[interrupt]["classId"]
    game._start_match_locked()
    game.map_objects.clear()
    player.x = player.z = 0
    game._give_xp_locked(player, 100)
    game._choose_upgrade_locked(player, "learn:" + interrupt)
    enemy = game.spawn_enemy_locked("bellwing", {"x": 1, "z": 0})
    ally = game.spawn_enemy_locked("brute", {"x": 2, "z": 0})
    ally.hp -= 10
    enemy.special_attack_at = 0
    game.wave["number"] = 5
    player.target_id = enemy.id
    if casting:
        game._start_enemy_cast_locked(enemy, player, "enemy_bolt", stamp[0])
        assert game.ground_effects
    game._cast_ability_locked(player, player.ability_slots[interrupt])
    assert enemy.hp == enemy.max_health and not enemy.stun_until
    assert not enemy.casting and not game.ground_effects
    game._tick_enemy_special_locked(enemy, stamp[0] + .99)
    if casting or interrupt == tactics.SILENCE:
        assert not enemy.casting and enemy.special_attack_at == 0
        game._tick_enemy_special_locked(enemy, stamp[0] + 1)
    assert enemy.casting["abilityId"] == "enemy_chime"


@pytest.fixture(params=[False, True], ids=["pve", "pvp"])
def execute_match(arena, request):
    key = "warrior_execute"
    if request.param:
        game, add, _, _ = arena
        warrior, victim = add("warrior"), add("mage", "red")
        victim.stats["maxHealth"] = 1000
    else:
        game = Game()
        warrior = game.add_player_locked()
        warrior.class_id = "warrior"
        game._start_match_locked()
        # Match the PvP fixture. A critical hit can refund more rage than Execute costs.
        warrior.stats["critChance"] = 0
        game.map_objects.clear()
        warrior.x = warrior.z = 0
        victim = game.spawn_enemy_locked("brute", {"x": 1, "z": 0})
        victim.max_health = 1000
    warrior.abilities, warrior.ability_slots = [key], {key: 1}
    warrior.resource, warrior.target_id = 80, victim.id
    return game, warrior, victim


def test_execute_requires_strictly_less_than_35_percent_before_spending_rage(execute_match):
    game, warrior, victim = execute_match
    key = "warrior_execute"
    use = game._cast_locked if isinstance(game, PvPGame) else game._cast_ability_locked
    for health in [1000, 351, 350]:
        victim.hp = health
        assert game._snapshot_locked(warrior.id)["players"][warrior.id]["executeReady"] is False
        use(warrior, 1, None)
        assert victim.hp == health and warrior.resource == 80
        assert not warrior.global_cooldown_until and key not in warrior.cooldowns
    victim.hp = 349
    assert game._snapshot_locked(warrior.id)["players"][warrior.id]["executeReady"] is True
    use(warrior, 1, None)
    assert victim.hp < 349 and warrior.resource < 80
    assert warrior.global_cooldown_until and key in warrior.cooldowns
    assert game._snapshot_locked(warrior.id)["players"][warrior.id]["executeReady"] is False


def test_execute_ready_uses_exact_cost_cooldowns_and_selected_target(execute_match):
    game, warrior, victim = execute_match
    now = time.monotonic()

    def snapshot():
        return game._snapshot_locked(warrior.id)["players"][warrior.id]

    warrior.stats["resourceCostMultiplier"] = .8
    victim.hp = 349.999
    warrior.resource = 23.999
    assert snapshot()["executeReady"] is False
    warrior.resource = 24
    warrior.target_id = None
    assert snapshot()["executeReady"] is False and warrior.target_id is None
    warrior.target_id = victim.id
    warrior.global_cooldown_until = now + .001
    assert snapshot()["executeReady"] is False
    warrior.global_cooldown_until = now
    warrior.cooldowns[tactics.EXECUTE] = now + .001
    assert snapshot()["executeReady"] is False
    warrior.cooldowns[tactics.EXECUTE] = now
    warrior.casting = dict(abilityId="warrior_strike", endAt=now + 1, duration=1)
    assert snapshot()["executeReady"] is False
    warrior.casting = None
    warrior.charge = Charge(victim.id, 1, 1)
    assert snapshot()["executeReady"] is False
    warrior.charge = None
    victim.x = 2.401
    assert snapshot()["executeReady"] is False
    victim.x = 2.4
    assert snapshot()["executeReady"] is True
    if isinstance(game, PvPGame):
        warrior.x, victim.x = 6, 8
        warrior.z = victim.z = 8.1  # Across the edge of a Skyreach pillar.
    else:
        game.map_objects.append(dict(x=1, z=0, radius=.3, blocksSight=True))
    assert snapshot()["executeReady"] is False
    warrior.abilities.clear()
    warrior.ability_slots.clear()
    assert "executeReady" not in snapshot()


def test_pvp_execute_ready_respects_gates_control_stealth_and_hostile_pets(arena):
    game, add, _, stamp = arena
    warrior, foe = add("warrior"), add("hunter", "red")
    warrior.abilities, warrior.ability_slots = [tactics.EXECUTE], {tactics.EXECUTE: 7}
    warrior.resource, warrior.target_id, foe.hp = 50, foe.id, 1

    def ready():
        return game._player_dict_locked(warrior, stamp[0])["executeReady"]

    game.gates_open_at = stamp[0] + 1
    assert not ready()
    stamp[0] += 1
    assert ready()
    warrior.stun_until = stamp[0] + 1
    assert not ready()
    stamp[0] += 1
    tactics.status(game, foe, warrior, tactics.DISARM, 1, stamp[0], True, "debuff")
    assert not ready()
    stamp[0] += 1
    assert ready()
    foe.stealth_until = stamp[0] + 1
    assert not ready()
    tactics.summon(game, foe, "hunter_call_wolf", stamp[0], True)
    pet = foe.battle.summons[0]
    warrior.target_id, pet.x, pet.z = pet.id, 1, 0
    assert not ready()
    pet.hp = 1
    assert ready()
    foe.team = warrior.team
    assert not ready()
    foe.team, pet.end = "red", stamp[0]
    assert not ready()


def test_frost_shield_and_barrier_have_independent_absorption_and_expiry(arena):
    game, add, cast, stamp = arena
    mage, priest, foe = add("mage"), add("priest"), add("hunter", "red")
    cast(priest, "priest_barrier", mage)
    barrier = 52 + .9 * priest.stats["spellPower"]
    assert mage.shield == pytest.approx(barrier)
    stamp[0] += 2
    cast(mage, tactics.FROST_SHIELD, priest)
    frost = 35 + .6 * mage.stats["spellPower"]
    assert not priest.shield and not tactics.frost_shield_active(priest, stamp[0])
    assert game._snapshot_locked(mage.id)["players"][mage.id]["shield"] == round(barrier + frost, 1)
    game._damage_locked(foe, mage, 10, "physical", "hunter_power_shot")
    assert mage.shield == pytest.approx(barrier) and not foe.slow_until
    stamp[0] += 4.1
    game._tick_player_locked(mage, stamp[0], .05)
    assert 0 < game._snapshot_locked(mage.id)["players"][mage.id]["shield"] < frost
    stamp[0] += 2
    game._tick_player_locked(mage, stamp[0], .05)
    assert not game._snapshot_locked(mage.id)["players"][mage.id]["shield"]


def test_reflected_fear_and_consumable_grounding(arena):
    game, add, cast, stamp = arena
    warrior, shaman, foe = add("warrior"), add("shaman"), add("warlock", "red")
    cast(warrior, tactics.REFLECT, warrior)
    cast(foe, "warlock_fear", warrior)
    assert foe.fear_until > stamp[0] and not warrior.fear_until
    assert not tactics.active(warrior, tactics.REFLECT, stamp[0])
    stamp[0] += 3
    cast(shaman, "shaman_grounding_totem", shaman)
    cast(foe, "warlock_shadow_bolt", warrior)
    assert not shaman.battle.summons and warrior.hp == warrior.stats["maxHealth"]
    assert any(e.get("status") == "grounded" for e in game.events)


def test_thunderstorm_interrupts_a_channel_without_stunning(arena):
    game, add, cast, stamp = arena
    shaman, priest = add("shaman"), add("priest", "red")
    cast(priest, tactics.FLAY, shaman)
    assert priest.casting
    cast(shaman, "shaman_thunderstorm", shaman)
    assert not priest.casting and not priest.stun_until and priest.x == 5
    assert any(e["type"] == "cast_cancelled" and e["sourceId"] == priest.id for e in game.events)
    game._tick_player_locked(priest, stamp[0] + 1, .05)
    assert shaman.hp == shaman.stats["maxHealth"]


def test_thunderstorm_interrupts_a_ranged_swing_but_keeps_the_target(arena):
    game, add, cast, stamp = arena
    shaman, hunter = add("shaman"), add("hunter", "red")
    hunter.target_id = shaman.id
    hunter.auto_attack_at = stamp[0]
    cast(shaman, "shaman_thunderstorm", shaman)
    game._tick_player_locked(hunter, stamp[0] + .05, .05)
    assert hunter.target_id == shaman.id and not hunter.stun_until
    assert shaman.hp == shaman.stats["maxHealth"]
    stamp[0] += hunter.stats["autoAttackInterval"]
    game._tick_player_locked(hunter, stamp[0], .05)
    assert shaman.hp < shaman.stats["maxHealth"]


def test_thunderstorm_cancels_only_affected_enemy_warnings():
    game = Game()
    player = game.add_player_locked()
    player.class_id = "shaman"
    game._start_match_locked()
    game.map_objects.clear()
    player.x = player.z = 0
    near, far = [game.spawn_enemy_locked("brute", {"x": x, "z": 0}) for x in (4, -6)]
    for enemy in (near, far):
        game._start_enemy_cast_locked(enemy, player, "enemy_volley", time.monotonic())
    assert {e["sourceId"] for e in game.ground_effects} == {near.id, far.id}
    game._finish_cast_locked(player, "shaman_thunderstorm", player.id)
    assert near.x == 8 and not near.casting and not near.stun_until
    assert far.x == -6 and far.casting
    assert {e["sourceId"] for e in game.ground_effects} == {far.id}


@pytest.mark.parametrize("cancel", [True, False])
def test_pve_ice_block_recast_after_gcd_or_natural_expiry(monkeypatch, cancel):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game = Game()
    mage = game.add_player_locked()
    mage.class_id = "mage"
    game._start_match_locked()
    key = "mage_ice_block"
    mage.abilities, mage.ability_slots = [key], {key: 3}
    game._cast_ability_locked(mage, 3)
    gcd = mage.global_cooldown_until
    assert now < gcd < 104 and mage.cooldowns[key] == 124
    now = gcd - .001
    game._cast_ability_locked(mage, 3)
    if not cancel:
        now = 103.999
    x = mage.x
    mage.input = {"right": True}
    game._tick_players_locked(now, .05)
    assert mage.x == x and game._damage_player_locked(mage, 10) == 0
    assert game._player_dict(mage, now)["iceBlocked"] and tactics.active(mage, key, now)
    now = gcd if cancel else 104.
    if cancel:
        mage.resource = 0
        game._cast_ability_locked(mage, 3)
        assert mage.resource == 0
    mage.input = {"right": True}
    game._tick_players_locked(now, .05)
    assert mage.cooldowns[key] == 124 and mage.global_cooldown_until <= now
    assert not game._player_dict(mage, now)["iceBlocked"] and not tactics.active(mage, key, now)
    assert mage.x > x and not mage.shield and game._damage_player_locked(mage, 10) == 10


def test_pve_cancelling_ice_block_preserves_a_separate_barrier():
    game = Game()
    mage = game.add_player_locked()
    mage.class_id = "mage"
    game._start_match_locked()
    mage.abilities, mage.ability_slots = ["mage_ice_block"], {"mage_ice_block": 2}
    mage.shield, mage.shield_until = 20, time.monotonic() + 6
    expires = mage.shield_until
    game._cast_ability_locked(mage, 2)
    assert game._damage_player_locked(mage, 30) == 0
    mage.global_cooldown_until = 0
    game._cast_ability_locked(mage, 2)
    assert mage.shield == 20 and mage.shield_until == expires
    assert game._damage_player_locked(mage, 30) == 10


def test_frost_nova_blocks_walking_for_three_seconds_but_not_auto_attacks(arena):
    game, add, cast, stamp = arena
    warrior, mage = add("warrior"), add("mage", "red")
    warrior.target_id = mage.id
    warrior.auto_attack_at = 0
    warrior.input = {"right": True}
    cast(mage, "mage_frost_nova", mage)
    snapshot = game._player_dict_locked(warrior, stamp[0])
    assert not snapshot["stunned"] and snapshot["stunRemaining"] == 0
    root, = snapshot["activeEffects"]
    assert root["abilityId"] == "mage_frost_nova" and root["remaining"] == 3
    assert root["kind"] == "debuff" and not root.get("stun")
    game._tick_player_locked(warrior, stamp[0], .05)
    assert mage.hp < mage.stats["maxHealth"]
    assert any(e["type"] == "auto_attack" and e["sourceId"] == warrior.id for e in game.events)
    stamp[0] = 102.999
    warrior.input = {"right": True}
    game._tick_player_locked(warrior, stamp[0], .05)
    assert (warrior.x, warrior.z) == (0, 0)
    stamp[0] = 103.
    game._tick_player_locked(warrior, stamp[0], .05)
    assert warrior.x > 0 and not tactics.active(warrior, "mage_frost_nova", stamp[0])


@pytest.mark.asyncio
async def test_frost_nova_preserves_a_cast_and_allows_another_during_the_root(arena):
    game, add, cast, stamp = arena
    caster, enemy = add("mage"), add("mage", "red")
    caster.resource, caster.target_id = 100, enemy.id
    caster.ability_slots = {"mage_frostbolt": 1}
    game._cast_locked(caster, 1, None)
    deadline = caster.casting["endAt"]
    stamp[0] += .2
    cast(enemy, "mage_frost_nova", enemy)
    await game.handle_message(caster.id, {"type": "input", "movement": {"right": True}})
    await game.handle_message(caster.id, {"type": "jump"})
    assert caster.casting["endAt"] == deadline and caster.jump_until <= stamp[0]
    stamp[0] = deadline
    game._tick_player_locked(caster, stamp[0], .05)
    assert (caster.x, caster.z) == (0, 0)
    hp = enemy.hp
    assert hp < enemy.stats["maxHealth"]
    # Holding the movement key still cannot move the caster or prevent the next cast.
    game._cast_locked(caster, 1, None)
    stamp[0] = caster.casting["endAt"]
    game._tick_player_locked(caster, stamp[0], .05)
    assert enemy.hp < hp and tactics.active(caster, "mage_frost_nova", stamp[0])


@pytest.mark.parametrize("key", [
    "warrior_charge", "warrior_heroic_leap", "warrior_intervene", "rogue_backstep",
    "rogue_shadowstep", "hunter_disengage", tactics.WILD, tactics.CIRCLE,
])
def test_frost_nova_rejects_repositioning_without_spending_resources_or_cooldowns(arena, key):
    game, add, cast, stamp = arena
    ability = game.abilities[key]
    actor, enemy = add(ability["classId"]), add("mage", "red")
    enemy.x = 4
    if key == tactics.CIRCLE:
        cast(actor, key, actor)
        actor.x = -1
        stamp[0] += 1
    cast(enemy, "mage_frost_nova", enemy)
    actor.resource = actor.stats["maxResource"]
    actor.ability_slots, actor.target_id = {key: 1}, enemy.id
    ground = {"x": 3, "z": 0} if ability["targetType"] in {"hybrid", "ground"} else None
    before = actor.x, actor.z, actor.resource, actor.global_cooldown_until
    game._cast_locked(actor, 1, ground)
    assert game.events[-1]["type"] == "cast_rejected" and game.events[-1]["status"] == "rooted"
    assert (actor.x, actor.z, actor.resource, actor.global_cooldown_until) == before
    assert not actor.charge and key not in actor.cooldowns
    stamp[0] += 3
    game._tick_player_locked(actor, stamp[0], .05)
    game._cast_locked(actor, 1, ground)
    assert actor.charge or (actor.x, actor.z) != before[:2]


def test_rooted_hunter_bot_keeps_shooting_when_target_moves_out_of_chase_range(arena):
    game, add, cast, stamp = arena
    hunter, mage = add("hunter"), add("mage", "red")
    hunter.is_bot = True
    hunter.ability_slots = {"hunter_power_shot": 1}
    hunter.resource = hunter.stats["maxResource"]
    cast(mage, tactics.FROST_NOVA, mage)
    mage.x = 11
    game._tick_player_locked(hunter, stamp[0], .05)
    assert hunter.casting["abilityId"] == "hunter_power_shot"
    stamp[0] = hunter.casting["endAt"]
    game._tick_player_locked(hunter, stamp[0], .05)
    assert mage.hp < mage.stats["maxHealth"]
    assert (hunter.x, hunter.z) == (0, 0)


def test_overlapping_frost_novas_release_when_the_last_one_expires(arena):
    game, add, cast, stamp = arena
    victim, first, second = add("priest"), add("mage", "red"), add("mage", "red")
    cast(first, tactics.FROST_NOVA, first)
    stamp[0] += 1
    cast(second, tactics.FROST_NOVA, second)
    victim.input = {"right": True}
    stamp[0] = 103.
    game._tick_player_locked(victim, stamp[0], .05)
    assert victim.x == 0 and not victim.stun_until
    stamp[0] = 104.
    game._tick_player_locked(victim, stamp[0], .05)
    assert victim.x > 0


def test_blink_breaks_frost_nova_and_restores_walking(arena):
    game, add, cast, stamp = arena
    mage, opponent = add("mage"), add("mage", "red")
    cast(opponent, "mage_frost_nova", opponent)
    assert tactics.active(mage, "mage_frost_nova", stamp[0])
    cast(mage, "mage_blink", mage)
    assert not tactics.active(mage, "mage_frost_nova", stamp[0])
    x = mage.x
    mage.input = {"right": True}
    game._tick_player_locked(mage, stamp[0], .05)
    assert mage.x > x


def test_freedom_can_break_own_root_but_not_stun(arena):
    game, add, cast, stamp = arena
    paladin, mage, other = add("paladin"), add("mage", "red"), add("mage", "red")
    cast(mage, "mage_frost_nova", mage)
    assert tactics.active(paladin, "mage_frost_nova", stamp[0]) and not paladin.stun_until
    cast(paladin, tactics.FREEDOM, paladin)
    assert not tactics.active(paladin, "mage_frost_nova", stamp[0])
    hp = paladin.hp
    cast(other, "mage_frost_nova", other)
    assert paladin.hp < hp and not tactics.active(paladin, "mage_frost_nova", stamp[0])
    paladin.input = {"right": True}
    game._tick_player_locked(paladin, stamp[0], .05)
    assert paladin.x > 0
    cast(mage, "mage_frostbolt", paladin)
    assert not paladin.slow_until
    stamp[0] += 20
    game._stun_locked(mage, paladin, "rogue_kidney_shot", 2)
    cast(paladin, tactics.FREEDOM, paladin)
    assert paladin.stun_until > stamp[0]
    assert not tactics.active(paladin, tactics.FREEDOM, stamp[0])


def test_freeing_a_rooted_ally_preserves_an_independent_stun(arena):
    game, add, cast, stamp = arena
    paladin, warrior = add("paladin"), add("warrior")
    mage, rogue = add("mage", "red"), add("rogue", "red")
    cast(rogue, "rogue_kidney_shot", warrior)
    deadline = warrior.stun_until
    assert deadline > stamp[0]
    cast(mage, "mage_frost_nova", mage)
    assert tactics.active(warrior, "mage_frost_nova", stamp[0])
    assert warrior.stun_until == deadline
    cast(paladin, tactics.FREEDOM, warrior)
    assert not tactics.active(warrior, "mage_frost_nova", stamp[0])
    assert warrior.stun_until == deadline
    cast(warrior, "warrior_strike", mage)
    assert "warrior_strike" not in warrior.cooldowns
    stamp[0] = deadline
    cast(warrior, "warrior_strike", mage)
    assert mage.hp < mage.stats["maxHealth"]


def test_freedom_clears_nova_but_preserves_ice_block_and_its_immunity(arena):
    game, add, cast, stamp = arena
    mage, paladin = add("mage"), add("paladin")
    enemy, other = add("mage", "red"), add("mage", "red")
    cast(enemy, "mage_frost_nova", enemy)
    cast(mage, tactics.ICE_BLOCK, mage)
    assert tactics.active(mage, "mage_frost_nova", stamp[0])
    assert tactics.active(mage, tactics.ICE_BLOCK, stamp[0])
    deadline = mage.stun_until
    assert deadline == stamp[0] + 4
    hp = mage.hp
    cast(other, "mage_frost_nova", other)
    assert mage.hp == hp and not tactics.active(mage, "mage_frost_nova", stamp[0], other.id)
    cast(paladin, tactics.FREEDOM, mage)
    assert not tactics.active(mage, "mage_frost_nova", stamp[0])
    assert mage.stun_until == deadline
    stamp[0] = deadline - .01
    mage.input = {"right": True}
    game._tick_player_locked(mage, stamp[0], .05)
    assert mage.x == 0 and game._player_dict_locked(mage, stamp[0])["iceBlocked"]
    stamp[0] = deadline
    game._tick_player_locked(mage, stamp[0], .05)
    assert mage.x > 0 and not game._player_dict_locked(mage, stamp[0])["iceBlocked"]


def test_attackers_can_kill_grounding_totem_directly(arena):
    game, add, cast, stamp = arena
    shaman, rogue = add("shaman"), add("rogue", "red")
    cast(shaman, "shaman_grounding_totem", shaman)
    pet = shaman.battle.summons[0]
    rogue.x, rogue.z = pet.x, pet.z
    cast(rogue, "rogue_eviscerate", pet)
    assert pet.hp == 0 and shaman.hp == shaman.stats["maxHealth"]
    assert not tactics.summons(shaman, stamp[0]).get("summons")


def test_intervene_once_and_not_on_periodics(arena):
    game, add, cast, _ = arena
    warrior, priest, enemy = add("warrior"), add("priest"), add("mage", "red")
    cast(warrior, tactics.INTERVENE, priest)
    game._damage_locked(enemy, priest, 10, "fire", "mage_fireball", periodic=True)
    before = priest.hp
    assert before < priest.stats["maxHealth"] and warrior.hp == warrior.stats["maxHealth"]
    game._damage_locked(enemy, priest, 10, "physical", "auto_attack")
    assert before == priest.hp
    assert warrior.stats["maxHealth"] - warrior.hp == pytest.approx(10 * .7 * .64 / (1 + warrior.stats["armor"]/100))
    game._damage_locked(enemy, priest, 10, "physical", "auto_attack")
    assert priest.hp < before


def test_mark_only_reveals_to_own_hunter_and_guides_wolf(arena):
    game, add, cast, stamp = arena
    hunter, ally, rogue, other = add("hunter"), add("hunter"), add("rogue", "red"), add("priest", "red")
    cast(hunter, "hunter_call_wolf", hunter)
    cast(hunter, tactics.MARK, rogue)
    cast(rogue, "rogue_vanish", rogue)
    assert tactics.visible(hunter, rogue, stamp[0])
    assert not tactics.visible(ally, rogue, stamp[0])
    hunter.target_id = other.id
    game._tick_player_locked(hunter, stamp[0], .05)
    assert hunter.battle.summons[0].target_id == rogue.id
    assert tactics.moving_away(game, hunter, -1, 0, stamp[0], True)
    assert not tactics.moving_away(game, hunter, 1, 0, stamp[0], True)


def test_succubus_replaces_demon_and_fear_has_diminishing_returns(arena):
    game, add, cast, stamp = arena
    warlock, enemy = add("warlock"), add("warrior", "red")
    cast(warlock, "warlock_summon_imp", warlock)
    assert warlock.bond.pet == "imp"
    cast(warlock, tactics.SUCCUBUS, warlock)
    assert not warlock.bond.pet and len(warlock.battle.summons) == 1
    for duration in [2, 1, 0]:
        stamp[0] += 5
        game._tick_player_locked(warlock, stamp[0], .05)
        assert max(0, enemy.fear_until - stamp[0]) == duration
    cast(warlock, "warlock_summon_warden", warlock)
    assert not warlock.battle.summons and warlock.bond.pet == "warden"


@pytest.mark.parametrize("form", ["bear", "cat"])
def test_wild_charge_uses_actual_form(arena, form):
    game, add, cast, stamp = arena
    druid, foe = add("druid"), add("warrior", "red")
    foe.x, foe.facing = 5, 0
    cast(druid, "druid_" + form + "_form", druid)
    interval = druid.stats["autoAttackInterval"]
    cast(druid, tactics.WILD, foe)
    assert game._distance(druid, foe) < 1.5
    if form == "bear":
        assert foe.slow_percent == 1 and foe.slow_until == pytest.approx(stamp[0] + 1.2)
    else:
        assert druid.z < foe.z
        assert druid.stats["autoAttackInterval"] == pytest.approx(interval / 1.35)


def test_disarm_blocks_weapon_skills_and_autos_but_not_defenses(arena):
    game, add, cast, stamp = arena
    rogue, warrior = add("rogue"), add("warrior", "red")
    cast(rogue, tactics.DISARM, warrior)
    warrior.auto_attack_at = 0
    cast(warrior, "warrior_strike", rogue)
    game._tick_player_locked(warrior, stamp[0], .05)
    assert rogue.hp == rogue.stats["maxHealth"] and "warrior_strike" not in warrior.cooldowns
    cast(warrior, "warrior_shield_wall", warrior)
    assert warrior.shield > 0


def test_mind_flay_extends_only_own_pain(arena):
    game, add, cast, stamp = arena
    priest, ally, victim = add("priest"), add("priest"), add("warrior", "red")
    for player in priest, ally:
        cast(player, tactics.PAIN, victim)
    stamp[0] += 2
    cast(priest, tactics.FLAY, victim)
    stamp[0] += .5
    game._tick_player_locked(priest, stamp[0], .05)
    assert [d["endAt"] for d in victim.dots] == [106.5, 106]
    assert victim.slow_percent == .4


def test_holy_shock_learned_in_waves_heals_or_damages_one_target_while_moving(arena):
    _, _, _, stamp = arena
    game = Game()
    paladin, ally = game.add_player_locked(), game.add_player_locked()
    paladin.class_id, ally.class_id = "paladin", "hunter"
    game._start_match_locked()
    game.map_objects.clear()
    game._give_xp_locked(paladin, 100)
    key = "paladin_holy_shock"
    game._choose_upgrade_locked(paladin, "learn:" + key)
    slot = paladin.ability_slots[key]
    cost = game.abilities[key]["resourceCost"]["amount"]
    assert cost > game.abilities["paladin_flash_of_light"]["resourceCost"]["amount"]
    paladin.input = {"right": True}
    paladin.x = paladin.z = ally.z = 0
    ally.x = 2
    paladin.hp = ally.hp = 10
    enemy = game.spawn_enemy_locked("brute", {"x": 4, "z": 0})
    hp = enemy.hp
    mana = paladin.resource
    paladin.ally_target_id = ally.id
    game._cast_ability_locked(paladin, slot)
    assert not paladin.casting and paladin.resource == mana - cost
    assert ally.hp > 10 and paladin.hp == 10 and enemy.hp == hp
    healed = ally.hp

    paladin.ally_target_id, paladin.target_id = None, enemy.id
    stamp[0] = paladin.global_cooldown_until
    game._cast_ability_locked(paladin, slot)
    assert enemy.hp == hp and paladin.resource == mana - cost
    stamp[0] = paladin.cooldowns[key]
    game._cast_ability_locked(paladin, slot)
    assert enemy.hp < hp and ally.hp == healed and paladin.hp == 10
    assert paladin.resource == mana - 2 * cost
    assert [(e["kind"], e["targetId"]) for e in game.events
            if e["type"] == "cast_complete" and e["abilityId"] == key] == [("heal", ally.id), ("damage", enemy.id)]


def test_arena_holy_shock_respects_target_preparation_and_counters(arena):
    game, add, cast, stamp = arena
    paladin, ally, foe = add("paladin"), add("hunter"), add("warrior", "red")
    key = "paladin_holy_shock"
    game._toggle_build_locked(paladin, "spell:" + key)
    slot = paladin.ability_slots[key]
    paladin.hp = ally.hp = 10
    paladin.resource = paladin.stats["maxResource"]
    game.gates_open_at = stamp[0] + 3
    game._select_target_locked(paladin, foe.id)
    game._cast_locked(paladin, slot, None)
    assert game.events[-1]["status"] == "early_attack" and key not in paladin.cooldowns
    game._select_target_locked(paladin, ally.id)
    game._cast_locked(paladin, slot, None)
    assert ally.hp > 10 and paladin.hp == 10

    stamp[0] = paladin.cooldowns[key]
    paladin.ally_target_id = None
    game._cast_locked(paladin, slot, None)
    assert paladin.hp > 10
    stamp[0] = paladin.cooldowns[key]
    hp = paladin.hp
    cast(paladin, key, foe)
    assert foe.hp < foe.stats["maxHealth"] and paladin.hp == hp
    assert game.events[-1]["school"] == "holy"
    stamp[0] = paladin.cooldowns[key]
    cast(foe, tactics.REFLECT, foe)
    cast(paladin, key, foe)
    # Reflection must return only the offensive half of the spell.
    assert len([e for e in game.events if e["type"] == "damage" and e["abilityId"] == tactics.REFLECT]) == 1


@pytest.mark.parametrize("key", ["paladin_blessing_of_might", tactics.KINGS])
def test_paladin_blessings_last_five_minutes_and_only_need_global_cooldown(arena, key):
    game, add, _, stamp = arena
    paladin, ally = add("paladin"), add("hunter")
    paladin.resource = paladin.stats["maxResource"]
    paladin.ability_slots = {key: 1}
    game._select_target_locked(paladin, ally.id)
    game._cast_locked(paladin, 1, None)
    first = tactics.active(ally, key, stamp[0])
    assert first["endAt"] == stamp[0] + 300
    game._select_target_locked(paladin, paladin.id)
    game._cast_locked(paladin, 1, None)
    assert not tactics.active(paladin, key, stamp[0])
    stamp[0] = paladin.global_cooldown_until
    game._cast_locked(paladin, 1, None)
    assert tactics.active(paladin, key, stamp[0])["endAt"] == stamp[0] + 300


def test_pve_blessings_persist_through_level_up_and_expire_independently(arena):
    _, _, _, stamp = arena
    game = Game()
    paladin, ally = game.add_player_locked(), game.add_player_locked()
    paladin.class_id, ally.class_id = "paladin", "hunter"
    game._start_match_locked()
    before = ally.stats["attackPower"]
    now = time.monotonic()
    for key in ["paladin_blessing_of_might", tactics.KINGS]:
        game._finish_cast_locked(paladin, key, ally.id)
        stamp[0] += 2
    game._give_xp_locked(ally, 100)
    base = before + game.classes["hunter"]["statGrowth"]["attackPower"]
    assert ally.stats["attackPower"] == pytest.approx(base * 1.1 * 1.12)
    game._tick_stat_buffs_locked(ally, now + 299)
    assert ally.stats["attackPower"] == pytest.approx(base * 1.1 * 1.12)
    game._tick_stat_buffs_locked(ally, now + 301)
    assert ally.stats["attackPower"] == pytest.approx(base * 1.1)
    game._tick_stat_buffs_locked(ally, now + 303)
    assert ally.stats["attackPower"] == pytest.approx(base)


def test_reflection_returns_dot_over_time_and_does_not_create_another_mirror(arena):
    game, add, cast, stamp = arena
    warrior, foe = add("warrior"), add("priest", "red")
    cast(warrior, tactics.REFLECT, warrior)
    cast(foe, tactics.PAIN, warrior)
    assert not warrior.dots and foe.dots[0]["sourceId"] == warrior.id
    assert foe.hp == foe.stats["maxHealth"]
    stamp[0] += 1
    game._tick_periodics_locked(foe, stamp[0])
    assert foe.hp < foe.stats["maxHealth"]
    assert not tactics.active(foe, tactics.REFLECT, stamp[0])


def test_reselecting_blinded_opponent_allows_intentional_attack(arena):
    game, add, cast, stamp = arena
    rogue, foe = add("rogue"), add("warrior", "red")
    cast(rogue, tactics.BLIND, foe)
    rogue.auto_attack_at = 0
    game._tick_player_locked(rogue, stamp[0], .05)
    assert not rogue.target_id and foe.stun_until > stamp[0]
    game._select_target_locked(rogue, foe.id)
    game._tick_player_locked(rogue, stamp[0], .05)
    assert foe.hp < foe.stats["maxHealth"] and foe.stun_until <= stamp[0]


@pytest.mark.parametrize("hero,skill", [("warrior", tactics.REFLECT), ("shaman", "shaman_grounding_totem")])
def test_pve_bolt_counter_does_not_consume_on_ground_effect(hero, skill):
    game = Game()
    player = game.add_player_locked()
    player.class_id = hero
    game._start_match_locked()
    game.map_objects.clear()
    player.x = player.z = 0
    player.resource = 100
    enemy = game.spawn_enemy_locked("goblin", {"x": 4, "z": 0})
    enemy.hp = 80
    hp = player.hp
    now = time.monotonic()
    game._finish_cast_locked(player, skill, player.id)
    for attack in ("enemy_small_meteor", "enemy_bolt"):
        # A nonlethal meteor can damage the totem without using its interception.
        game._warn_locked(enemy.id, attack, [{"x": 0, "z": 0}], 2 if attack == "enemy_small_meteor" else 20, now - 2)
        game._resolve_warnings_locked(now + .01)
        if attack == "enemy_small_meteor":
            assert player.hp < hp
            hp = player.hp
    assert player.hp == hp
    if hero == "warrior":
        assert enemy.hp < 80 and not tactics.active(player, skill, now)
    else:
        assert enemy.hp == 80 and not player.battle.summons
