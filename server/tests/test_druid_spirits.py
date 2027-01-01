"""Caster forms exercise the same cast, tick and slot paths as human players."""
import time

import pytest

from app import tactics
from app.game import Game
from app.pvp_game import PvPGame

TREE, OWL = "druid_tree_form", "druid_owl_form"
MOON, STARS = "druid_moonfire", "druid_starfall"
REJUV, GROWTH = "druid_rejuvenation", "druid_wild_growth"
BLOOM, FIRE = "druid_bloom", "druid_starfire"


@pytest.fixture(params=[Game, PvPGame], ids=["waves", "arena"])
def combat(request, monkeypatch):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game = request.param()
    hero = game.add_player_locked()
    hero.class_id = "druid"
    pvp = isinstance(game, PvPGame)
    if pvp:
        hero.team = "blue"
        for key in (MOON, TREE, OWL, REJUV, GROWTH, STARS):
            game._toggle_build_locked(hero, "spell:" + key)
        game.match_state, game.selected_arena = "running", "skyreach"
        foe = game.add_player_locked()
        foe.class_id, foe.team, foe.spectator = "warrior", "red", False
        game._preview_stats_locked(foe)
        foe.stats["armor"] = 0
        foe.hp = foe.stats["maxHealth"]
    else:
        game._start_match_locked()
        game.map_objects.clear()
        for key in (TREE, OWL, REJUV, GROWTH, STARS):
            hero.pending_upgrades = game._level_choices_locked(hero)
            game._choose_upgrade_locked(hero, "learn:" + key)
        foe = game.spawn_enemy_locked("brute", {"x": 1, "z": 0})
        foe.armor = 0
    hero.hp, hero.resource = hero.stats["maxHealth"], hero.stats["maxResource"]
    hero.x, hero.z, foe.x, foe.z = 0, 0, 1, 0
    hero.target_id = foe.id
    monkeypatch.setattr("random.random", lambda: .99)

    def cast(key):
        nonlocal now
        now = max(now, hero.global_cooldown_until)
        slot = tactics.action_bar(hero, game.form_skills)[1][key]
        (game._cast_locked if pvp else game._cast_ability_locked)(hero, slot, None)
        return game._snapshot_locked(hero.id)["players"][hero.id]

    def tick():
        nonlocal now
        now = hero.casting["endAt"] if hero.casting else now + .2
        if pvp:
            game._tick_player_locked(hero, now, 0)
        else:
            game._tick_players_locked(now, 0)

    return game, hero, foe, cast, tick


@pytest.mark.parametrize("form,allowed,blocked", [
    (TREE, {BLOOM, REJUV, GROWTH}, STARS),
    (OWL, {FIRE, MOON, STARS}, GROWTH),
])
def test_caster_form_excludes_other_spells_and_all_melee(combat, form, allowed, blocked):
    game, hero, foe, cast, tick = combat
    cast(form)
    forms = {"druid_bear_form", "druid_cat_form", TREE, OWL}
    assert {k for k, a in game.abilities.items() if a["classId"] == "druid"
            and game._ability_form_allowed_locked(hero, a)} == forms | allowed
    before = hero.resource
    cast(blocked)
    assert hero.resource == before and not hero.casting and blocked not in hero.cooldowns
    hp = foe.hp
    hero.auto_attack_at = 0
    tick()
    assert foe.hp == hp and hero.auto_attack_at <= time.monotonic()


def test_tree_boosts_direct_healing_and_every_hot(combat):
    game, hero, _, cast, tick = combat
    cast(TREE)
    power = hero.stats["spellPower"]
    hero.hp = 5
    cast(BLOOM)
    assert hero.casting["duration"] == pytest.approx(1.5)
    tick()
    assert hero.hp - 5 == pytest.approx((30 + .78 * power) * 1.15)
    assert hero.healing_received == hero.healing_done == pytest.approx(hero.hp - 5)
    cast(REJUV)
    cast(GROWTH)
    cast(OWL)
    rejuv_base = 7 if isinstance(game, PvPGame) else 8
    assert {h["abilityId"]: h["amount"] for h in hero.hots} == pytest.approx({
        REJUV: (rejuv_base + .16 * power) * 1.15, GROWTH: (9 + .14 * power) * 1.15})


def test_owl_boosts_direct_and_periodic_damage_and_cast_speed(combat):
    game, hero, foe, cast, tick = combat
    pvp = isinstance(game, PvPGame)
    reduction = game.damage_multiplier if pvp else 1
    cast(OWL)
    power = hero.stats["spellPower"]
    hp = foe.hp
    cast(FIRE)
    assert hero.casting["duration"] == pytest.approx(1.7 / 1.05)
    tick()
    assert hp - foe.hp == pytest.approx((24 + .7 * power) * 1.05 * reduction)
    hp = foe.hp
    cast(MOON)
    assert hp - foe.hp == pytest.approx((18 + .45 * power) * 1.05 * reduction)
    assert foe.dots[0]["amount"] == pytest.approx((6 + .1 * power) * 1.05)
    cast(STARS)
    aura = (game.ground_effects if pvp else hero.auras)[-1]
    assert aura["amount"] == pytest.approx((8 + .14 * power) * 1.05)
    cast(TREE)
    assert hero.stats["castSpeed"] == pytest.approx(1)
    assert OWL not in {e["abilityId"] for e in hero.active_effects}
    hero.resource = 0
    assert cast(TREE)["form"] is None


@pytest.mark.parametrize("form,bonus,base", [(OWL, FIRE, REJUV), (TREE, BLOOM, MOON)])
def test_free_form_spell_follows_the_replaced_key_and_stops_on_cancel(combat, form, bonus, base):
    game, hero, foe, cast, tick = combat
    shifted = cast(form)
    assert shifted["formSkillReplaces"] == base
    assert shifted["abilitySlots"][bonus] == hero.ability_slots[base]
    game._set_ability_slot_locked(hero, bonus, 9)
    assert hero.ability_slots[base] == 9
    cast(bonus)
    assert hero.casting
    tactics.cancel_buff(game, hero, form, time.monotonic(), isinstance(game, PvPGame))
    assert not hero.casting and not hero.shapeshift_form
    assert hero.stats["castSpeed"] == pytest.approx(1)
    assert bonus not in hero.abilities and base in hero.abilities


def test_starfire_uses_free_key_when_owl_keeps_moonfire(combat):
    game, hero, _, cast, _ = combat
    hero.abilities.remove(REJUV)
    free = hero.ability_slots.pop(REJUV)
    shifted = cast(OWL)
    assert shifted["formSkillReplaces"] is None
    assert shifted["abilitySlots"] == {**hero.ability_slots, FIRE: free}
    assert shifted["abilitySlots"][MOON] == hero.ability_slots[MOON]

@pytest.mark.parametrize("form", [OWL, TREE])
def test_caster_form_never_swings_at_a_summon(form, monkeypatch):
    monkeypatch.setattr(time, "monotonic", lambda: 100.)
    game = PvPGame()
    hero, owner = game.add_player_locked(), game.add_player_locked()
    hero.team, hero.class_id = "blue", "druid"
    owner.team, owner.class_id = "red", "hunter"
    game._toggle_build_locked(hero, "spell:" + form)
    game.match_state, game.selected_arena = "running", "skyreach"
    hero.hp = hero.resource = 100
    hero.x = hero.z = 0
    pet = tactics.Summon("red:pet:1", "hunter_call_wolf", "wolf", 1, 0, 0, 0, 100, 100, 150, 150, 150, 0)
    owner.battle.summons.append(pet)
    hero.target_id = pet.id
    game._cast_locked(hero, hero.ability_slots[form], None)
    hero.auto_attack_at = 0
    game._tick_player_locked(hero, time.monotonic(), 0)
    assert pet.hp == 100
    if form == OWL:
        tactics.direct_pet_hit(game, hero, pet, game.abilities[FIRE])
        assert pet.hp == pytest.approx(100 - game.damage_multiplier * 1.05 * (24 + .7 * hero.stats["spellPower"]))


def test_cast_speed_upgrade_in_owl_survives_leaving_it():
    game = Game()
    hero = game.add_player_locked()
    hero.class_id = "druid"
    game._start_match_locked()
    game._give_xp_locked(hero, 300)
    game._choose_upgrade_locked(hero, "learn:" + OWL)
    game._cast_ability_locked(hero, hero.ability_slots[OWL])
    game._choose_upgrade_locked(hero, "cast_speed")
    assert hero.stats["castSpeed"] == pytest.approx(1.05 * 1.10)
    tactics.cancel_buff(game, hero, OWL, time.monotonic(), False)
    assert hero.stats["castSpeed"] == pytest.approx(1.10)
