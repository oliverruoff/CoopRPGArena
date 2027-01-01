"""Exercise player inputs and the shared combat rules in both worlds."""
import time

import pytest

from app import motion, tactics
from app.game import Game
from app.pvp_game import PvPGame

SPELLS = {
    "warrior": ("spell_reflection", "intervene"),
    "hunter": ("call_wolf", "hunters_mark"),
    "priest": ("mind_flay", "vampiric_embrace"),
    "mage": ("polymorph", "mirror_image"),
    "rogue": ("blind", "dismantle"),
    "druid": ("cyclone", "wild_charge"),
    "shaman": ("grounding_totem", "spirit_wolves"),
    "paladin": ("hand_of_freedom", "blessing_of_kings"),
    "deathknight": ("death_pact", "army_of_the_dead"),
    "warlock": ("demonic_circle", "summon_succubus"),
}


@pytest.fixture(params=[False, True], ids=["coop", "arena"])
def fight(request):
    pvp = request.param

    def prepare(hero):
        game = PvPGame() if pvp else Game()
        caster = game.add_player_locked()
        caster.class_id = hero
        spells = [hero + "_" + suffix for suffix in SPELLS[hero]]
        if pvp:
            game.arena_choice = "skyreach"
            caster.team, caster.ready = "blue", True
            caster.build = ["spell:" + s for s in spells] + ["stat:max_health"] * 8
            target = game.add_player_locked()
            target.team, target.ready, target.class_id = "red", True, "warrior"
            game._equip_kit_locked(target)
            game._start_match_locked()
            game.gates_open_at = time.monotonic() - .1
            cast = game._cast_locked
        else:
            game._start_match_locked()
            game.map_objects.clear()
            caster.level = 10
            for spell in spells:
                caster.pending_upgrades = game._level_choices_locked(caster)
                game._choose_upgrade_locked(caster, "learn:" + spell)
                assert spell in caster.abilities
            target = game.spawn_enemy_locked("goblin", {"x": 1, "z": 0})
            target.max_health = 500
            cast = game._cast_ability_locked
        caster.x = caster.z = target.z = 0
        target.x = 1.65
        target.hp = 150
        caster.hp = caster.stats["maxHealth"] * .45
        caster.target_id = target.id
        caster.auto_attack_at = time.monotonic() + 100

        def use(index, ground=None):
            caster.global_cooldown_until = 0
            caster.resource = caster.stats["maxResource"]
            key = spells[index]
            cast(caster, caster.ability_slots[key], ground)
            assert not any(e["type"] == "cast_rejected" and e["abilityId"] == key for e in game.events), game.events
            if caster.casting and key not in tactics.CHANNELS:
                if pvp:
                    game._tick_player_locked(caster, caster.casting["endAt"] + .01, .05)
                else:
                    game._tick_players_locked(caster.casting["endAt"] + .01, .05)
            return key

        return game, caster, target, use, pvp

    return prepare


@pytest.mark.parametrize("hero", SPELLS)
@pytest.mark.parametrize("index", [0, 1])
def test_learn_and_cast(fight, hero, index):
    game, caster, target, use, pvp = fight(hero)
    key = use(index, {"x": 2, "z": 2} if index and hero in ("warrior", "druid") else None)
    if key in tactics.CHANNELS:
        assert caster.casting["abilityId"] == key
        tactics.tick_channel(game, caster, caster.casting["endAt"], pvp)
        assert not caster.casting
    if key in tactics.SUMMON:
        snapshot = game._snapshot_locked(caster.id)
        pets = snapshot["players"][caster.id]["summons"]
        attack = snapshot["abilities"][key].get("summonAttack")
        assert len(pets) == (attack["count"] if attack else 1)
        assert all(p["abilityId"] == key for p in pets)
    elif key == tactics.WILD:
        assert caster.x == pytest.approx(2)
    elif key == tactics.FLAY:
        assert target.hp < 150
    else:
        actor = target if game.abilities[key]["targetType"] == "enemy" else caster
        assert tactics.active(actor, key, time.monotonic()), (key, actor.active_effects)


def test_polymorph_duration_and_damage_break(fight):
    game, player, target, use, pvp = fight("mage")
    key = use(0)
    status = tactics.active(target, key, time.monotonic())
    assert status["duration"] == (6 if pvp else 7)
    assert target.stun_until == pytest.approx(status["endAt"], abs=.01, rel=0)
    tactics.hit(game, player, target, 8, "frost", "mage_frostbolt", pvp)
    assert not tactics.active(target, key, time.monotonic())


def test_kings_refresh_and_expire(fight):
    game, player, _, use, pvp = fight("paladin")
    before = dict(player.stats)
    use(1)
    use(1)
    assert player.stats["moveSpeed"] == pytest.approx(before["moveSpeed"] * 1.10)
    assert player.hp == pytest.approx(player.stats["maxHealth"] * .45)
    use(0)
    assert player.stats["moveSpeed"] == pytest.approx(before["moveSpeed"] * 1.1 * 1.15)
    expire = game._expire_buffs_locked if pvp else game._tick_stat_buffs_locked
    expire(player, time.monotonic() + 5)
    assert player.stats["moveSpeed"] == pytest.approx(before["moveSpeed"] * 1.10)
    expire(player, time.monotonic() + 299)
    assert player.stats["moveSpeed"] == pytest.approx(before["moveSpeed"] * 1.10)
    expire(player, time.monotonic() + 301)
    assert player.stats == pytest.approx(before)


def test_breakable_blind_and_protected_cyclone(fight):
    for hero in ("rogue", "druid"):
        game, player, target, use, pvp = fight(hero)
        key = use(0)
        if pvp:
            game._damage_locked(player, target, 8, "shadow", "priest_shadow_word_pain", periodic=True)
        else:
            game._damage_enemy_locked(player, target, 8, "shadow", 1, "priest_shadow_word_pain")
        if hero == "rogue":
            assert target.hp < 150 and not tactics.active(target, key, time.monotonic())
            assert target.stun_until <= time.monotonic()
        else:
            assert target.hp == 150 and tactics.protected(target, time.monotonic())


def test_army_pushback_expiry_and_cooldown(fight):
    game, player, target, use, pvp = fight("deathknight")
    key = use(1)
    now = player.casting["startAt"]
    assert player.cooldowns[key] - now == pytest.approx(90)
    tactics.tick_channel(game, player, now + .49, pvp)
    assert not player.battle.summons
    tactics.tick_channel(game, player, now + .5, pvp)
    assert len(player.battle.summons) == 1
    for _ in range(2):
        if pvp:
            game._damage_locked(target, player, 2, "physical", "warrior_strike")
        else:
            game._damage_player_locked(player, 2)
    assert player.casting["endAt"] == pytest.approx(now + 4, abs=.001, rel=0)
    tactics.tick_channel(game, player, now + 4, pvp)
    assert len(player.battle.summons) == 8
    tactics.tick_summons(game, player, now + 14.1, .05, pvp)
    assert not player.battle.summons


def test_pact_pays_all_eight_ticks_through_shield(fight):
    game, player, _, use, pvp = fight("deathknight")
    use(0)
    maximum = player.stats["maxHealth"]
    assert player.hp == pytest.approx(maximum * .70)
    player.shield = 50
    tick = game._tick_periodics_locked if pvp else game._tick_player_dots_locked
    for i in range(1, 9):
        tick(player, time.monotonic() + i + .01)
        assert player.hp == pytest.approx(maximum * (.70 - i * (.12 if pvp else .15) / (1 + player.stats["armor"]/100) / 8))
    assert player.shield == 50


def test_return_to_circle(fight):
    game, player, _, use, pvp = fight("warlock")
    key = use(0)
    assert player.cooldowns.get(key, 0) <= time.monotonic()
    player.x = 7
    motion.begin(player, time.monotonic(), 10)
    use(0)
    assert player.x == 0 and not player.battle.summons
    assert player.jump is None and player.jump_until == 0
    assert player.cooldowns[key] > time.monotonic() + 21


def test_embrace_heals_from_actual_shadow_damage(fight):
    game, player, victim, use, pvp = fight("priest")
    use(1)
    use(0)
    before = player.hp
    tactics.tick_channel(game, player, player.casting["startAt"] + .5, pvp)
    assert player.hp > before
    assert player.hp - before == pytest.approx((150 - victim.hp) * .30)
