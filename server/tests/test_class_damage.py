import time
from types import SimpleNamespace

import pytest

from app import dark_classes, tactics
from app.game import Game
from app.pvp_game import PvPGame


@pytest.fixture(params=[Game, PvPGame], ids=["pve", "pvp"])
def fight(request, hero):
    game = request.param()
    attacker = game.add_player_locked()
    attacker.class_id = hero
    if isinstance(game, PvPGame):
        target = game.add_player_locked()
        attacker.team, target.team = "blue", "red"
        target.class_id = "warrior"
        game.match_state, game.selected_arena = "running", "skyreach"
        for player in (attacker, target):
            player.spectator = False
            game._preview_stats_locked(player)
        target.stats.update(armor=0, resistance=0)
    else:
        game._start_match_locked()
        game.map_objects.clear()
        target = game.spawn_enemy_locked("brute", {"x": 1, "z": 0})
        target.armor = target.resistance = 0
    target.hp, target.x, target.z = 1000, 1, 0
    attacker.x = attacker.z = attacker.auto_attack_at = 0
    attacker.hp = attacker.resource = 100
    attacker.target_id = target.id
    attacker.stats.update(attackPower=40, critChance=0)
    return game, attacker, target


@pytest.mark.parametrize("hero,coop_factor,arena_factor", [
    ("hunter", .925 * 1.08, .85 * 1.08),
    ("rogue", .925, .85),
    ("warrior", 1, 1),
])
@pytest.mark.parametrize("critical", [False, True])
def test_auto_scales_base_and_power_once_including_crits(fight, hero, coop_factor, arena_factor, critical):
    game, actor, target = fight
    actor.stats.update(critChance=int(critical), critMultiplier=2)
    pvp = isinstance(game, PvPGame)
    if pvp:
        game._tick_player_locked(actor, time.monotonic(), .05)
    else:
        game._tick_players_locked(time.monotonic(), .05)
    factor = arena_factor * .64 if pvp else coop_factor
    raw = actor.stats["autoAttackDamage"] + 40 * .35
    assert 1000 - target.hp == pytest.approx(raw * (2 if critical else 1) * factor)


@pytest.mark.parametrize("hero,key", [
    ("hunter", "hunter_power_shot"), ("rogue", "rogue_backstep"),
    ("hunter", "hunter_explosive_shot"), ("rogue", "rogue_poisoned_blades"),
])
def test_direct_and_periodic_damage_use_one_class_modifier_each(fight, hero, key):
    game, actor, target = fight
    pvp = isinstance(game, PvPGame)
    if pvp:
        game._finish_cast_locked(actor, key, target.id, None, False)
    else:
        game._finish_cast_locked(actor, key, target.id)

    def damage(effect):
        return (effect["amount"] + 40 * effect["scaling"]["coefficient"]) * (.95 * .64 if pvp else .975)

    effects = game.abilities[key]["effects"]
    assert 1000 - target.hp == pytest.approx(damage(effects[0]))
    if len(effects) == 2:
        before = target.hp
        tick = game._tick_periodics_locked if pvp else game._tick_dots_locked
        tick(target, time.monotonic() + 1.1)
        assert before - target.hp == pytest.approx(damage(effects[1]))


def test_blade_flurry_keeps_ability_id_for_class_damage():
    game = Game()
    actor = game.add_player_locked()
    actor.class_id = "rogue"
    game._start_match_locked()
    game.map_objects.clear()
    actor.x = actor.z = 0
    actor.stats.update(critChance=0, attackPower=40)
    enemy = game.spawn_enemy_locked("brute", {"x": 1, "z": 0})
    enemy.armor = 0
    before = enemy.hp
    game._finish_cast_locked(actor, "rogue_blade_flurry", actor.id)
    game._tick_player_auras_locked(actor, time.monotonic())
    assert before - enemy.hp == pytest.approx((6 + 40 * .16) * .975)


@pytest.mark.parametrize("key,factor", [("auto_attack", .918), ("hunter_power_shot", .95)])
def test_pvp_attacks_on_summons_use_same_damage_factors(key, factor):
    game = PvPGame()
    actor = game.add_player_locked()
    actor.class_id = "hunter"
    pet = SimpleNamespace(hp=100, id="enemy:pet:1", x=1, z=0)
    tactics.hit_pet(game, actor.id, pet, 100 * game.damage_multiplier, key)
    assert pet.hp == pytest.approx(100 - 64 * factor)


@pytest.mark.parametrize("hero,key,raw,interval,count,school", [
    ("hunter", "hunter_call_wolf", 3 + .17 * 40, 1.6, 1, "physical"),
    ("mage", "mage_mirror_image", (32 + .72 * 25) * .12, 1.6, 2, "arcane"),
    ("shaman", "shaman_spirit_wolves", 3 + .13 * 25, 1.5, 2, "physical"),
    ("deathknight", tactics.ARMY, 1.1 + .045 * 40, 1.8, 10, "physical"),
    ("warlock", tactics.SUCCUBUS, 2.5 + .09 * 25, 1.9, 1, "physical"),
    ("warlock", "warlock_summon_imp", 5 + .18 * 25, 2, 1, "fire"),
    ("warlock", "warlock_summon_warden", (5 + .18 * 25) * .6, 2, 1, "shadow"),
])
def test_summon_preview_matches_each_hit(fight, hero, key, raw, interval, count, school):
    game, actor, target = fight
    actor.stats["spellPower"] = 25
    snapshot = game._snapshot_locked(actor.id)
    ability = snapshot["abilities"][key]
    attack = ability["summonAttack"]
    scaling = attack["scaling"]
    assert attack["amount"] + scaling["coefficient"] * actor.stats[scaling["stat"]] == pytest.approx(raw)
    assert (attack["interval"], attack["count"], attack["school"]) == (interval, count, school)
    assert len(ability["effects"]) == 1 and "amount" not in ability["effects"][0]

    pvp = isinstance(game, PvPGame)
    now = time.monotonic()
    if not pvp:
        game.wave["state"] = "active"
    if key in tactics.SUMMON:
        tactics.summon(game, actor, key, now, pvp)
        pet = actor.battle.summons[0]
        pet.x, pet.z = target.x, target.z
        tactics.tick_summons(game, actor, pet.attack_at, 0, pvp)
        assert pet.attack_at == pytest.approx(now + .55 + interval, rel=0, abs=.001)
    else:
        dark_classes.apply(game, actor, [], key, ability["effects"][0], 0, now, pvp)
        dark_classes.tick_demon(game, actor, actor.bond.attack_at, pvp)
        assert actor.bond.attack_at == pytest.approx(now + .45 + interval, rel=0, abs=.001)
    hits = [e for e in game.events if e["type"] == "damage" and e["abilityId"] == key]
    assert hits and all(e["school"] == school for e in hits)
    hero_data = snapshot["classes"][hero]
    factor = hero_data.get("damageMultipliers", {}).get("ability", 1) * hero_data.get("arenaDamageMultiplier", 1)
    assert 1000 - target.hp == pytest.approx(raw * factor * len(hits))
