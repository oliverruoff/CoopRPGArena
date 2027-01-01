"""Use the same lobby actions, attributes and combat paths as a connected player."""
import time

import pytest

from app import combat_stats, tactics
from app.game import Game
from app.molten import MoltenCore
from app.naxx import NaxxGame
from app.pvp_game import PvPGame
from app.spire import SpireGame


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, MoltenCore, NaxxGame, SpireGame, PvPGame])
@pytest.mark.parametrize("hero", ["warrior", "paladin"])
async def test_weapon_selection_rebuilds_points_and_locks_at_start(kind, hero):
    game = kind()
    player = game.add_player_locked()

    async def send(action, **data):
        await game.handle_message(player.id, dict(type=action, **data))

    if kind is PvPGame:
        await send("select_team", team="blue")
        await send("add_training_bot", classId="hunter", side="enemy")
    await send("select_class", classId=hero)
    dd = player.stats.copy()
    assert player.combat_role == "damage"
    if kind is Game:
        for stat in ("attack_power", "armor", "max_health"):
            await send("choose_lobby_upgrade", upgradeId=stat)
    else:
        await send("quick_build")
    damage = player.stats.copy()
    auto = lambda: tactics.auto_attack(game, player, pvp=kind is PvPGame)[0]
    assert damage["attackPower"] > dd["attackPower"]
    assert auto() == pytest.approx(dd["autoAttackDamage"] + damage["attackPower"] * .35)
    await send("ready", ready=True)
    await send("select_role", combatRole=["tank"])
    assert player.ready and player.stats == damage
    await send("select_role", combatRole="tank")
    assert not player.ready and not game.countdown_until
    tank = player.stats.copy()
    assert tank["attackPower"] < damage["attackPower"] / 2
    assert tank["armor"] > damage["armor"] + 30
    assert tank["maxHealth"] == damage["maxHealth"]
    assert auto() < (dd["autoAttackDamage"] + damage["attackPower"] * .35) / 2
    for role, expected in (("damage", damage), ("tank", tank)):
        await send("select_role", combatRole=role)
        assert player.stats == expected
    await send("ready", ready=True)
    game._start_match_locked()
    assert game.match_state == "running"
    await send("select_role", combatRole="damage")
    await send("select_class", classId=hero, combatRole="damage")
    assert player.stats == tank
    assert game._snapshot_locked(player.id)["players"][player.id]["combatRole"] == "tank"


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, MoltenCore, PvPGame])
async def test_role_does_not_leak_into_other_classes_or_other_players(kind):
    game = kind()
    player = game.add_player_locked()
    for hero in ("warrior", "paladin", "rogue", "mage"):
        await game.handle_message(player.id, dict(type="select_class", classId=hero, combatRole="tank"))
        await game.handle_message(player.id, dict(type="select_role", combatRole="tank"))
        assert combat_stats.is_tank(player) == (hero in ("warrior", "paladin"))
        if hero in ("mage", "rogue"):
            assert player.stats == game.classes[hero]["baseStats"]
    for hero in ("warrior", "paladin"):
        await game.handle_message(player.id, dict(type="add_training_bot", classId=hero, botRole="tank"))
        bot = list(game.players.values())[-1]
        assert bot.combat_role == "tank"
        armor = bot.stats["armor"]
        await game.handle_message(player.id, dict(type="set_bot_role", botId=bot.id, botRole="damage"))
        assert bot.combat_role == "damage" and bot.stats["armor"] < armor


@pytest.mark.parametrize("hero", ["druid", "deathknight"])
def test_stance_and_level_up_commute_even_with_a_buff_and_repeated_swaps(hero):
    game = Game()
    shifted, normal = game.add_player_locked(), game.add_player_locked()
    shifted.class_id = normal.class_id = hero
    game._start_match_locked()
    now = time.monotonic()
    key = combat_stats.TANK_STANCES[hero]
    tactics.apply_stats(game, shifted, shifted, tactics.KINGS, tactics.KING_STATS, 120, now, False)
    game._finish_cast_locked(shifted, key, shifted.id)
    assert combat_stats.is_tank(shifted)
    for player in (shifted, normal):
        game._give_xp_locked(player, 1000)
        for stat in ("armor", "attack_power", "max_health"):
            game._choose_upgrade_locked(player, stat)
    game._tick_stat_buffs_locked(shifted, now + 121)
    assert shifted.stats["armor"] > normal.stats["armor"] + 30
    assert shifted.stats["attackPower"] < normal.stats["attackPower"]
    first = shifted.stats.copy()
    for _ in range(3):
        tactics.cancel_buff(game, shifted, key, now, False)
        assert not combat_stats.is_tank(shifted)
        assert shifted.stats == pytest.approx(normal.stats)
        shifted.cooldowns.clear()
        shifted.global_cooldown_until = 0
        game._finish_cast_locked(shifted, key, shifted.id)
        assert shifted.stats == pytest.approx(first)


@pytest.mark.parametrize("hero", ["warrior", "paladin", "druid", "deathknight"])
def test_only_active_tanks_get_threat_and_mitigation_in_a_real_raid_pull(hero):
    game = MoltenCore()
    leader, tank = game.add_player_locked(), game.add_player_locked(bot=True)
    tank.bot_role = "tank"
    for player in (leader, tank):
        game._equip_bot_locked(player, hero)
    game._start_match_locked()
    now = time.monotonic()
    game._regroup_locked([leader], now)
    assert combat_stats.is_tank(tank) and not combat_stats.is_tank(leader)
    enemy = next(iter(game.enemies.values()))
    enemy.hp = 1000
    for player in (leader, tank):
        player.stats["critChance"] = 0
        game._damage_enemy_locked(player, enemy, 10, "holy", 1, "auto_attack")
    assert enemy.threat[tank.id] == pytest.approx(4 * enemy.threat[leader.id])
    assert enemy.target_id == tank.id
    hit = dict(abilityId="auto_attack", damage=100, sourceId=enemy.id)
    for i, school in enumerate(("fire", "physical", "frost")):
        losses = [game._warning_damage_locked(p, dict(hit, school=school), enemy, 1, now+i)
                  for p in (leader, tank)]
        assert losses[1] < .6 * losses[0]
        for damage, player in zip(losses, (leader, tank)):
            assert damage == pytest.approx(100 / (1 + player.stats["armor"] / 100))


@pytest.mark.parametrize("spell,base_threat,ticks", [
    ("paladin_avengers_shield", 1.8, 1),
    ("paladin_consecration", 1.6, 4),
])
def test_paladin_tank_threat_applies_to_every_bounce_and_aura_tick(spell, base_threat, ticks):
    game = Game()
    damage, tank = game.add_player_locked(), game.add_player_locked()
    combat_stats.equip(damage, "paladin", "damage")
    combat_stats.equip(tank, "paladin", "tank")
    game._start_match_locked()
    game.map_objects.clear()
    game.enemies.clear()
    pack = [game.spawn_enemy_locked("brute", {"x": x, "z": 0}) for x in (1, 2, 3)]
    # A fourth enemy is close enough for another bounce but outside the aura.
    spare = game.spawn_enemy_locked("brute", {"x": 6, "z": 0})

    for player, multiplier in ((damage, 1), (tank, 4 * 2.5)):
        player.x = player.z = 0
        player.stats["critChance"] = 0
        player.abilities, player.ability_slots = [spell], {spell: 1}
        player.target_id = pack[0].id
        for tick in range(ticks):
            before = [(e.hp, e.threat.get(player.id, 0)) for e in pack]
            if tick == 0:
                game._cast_ability_locked(player, 1)
            if spell == "paladin_consecration":
                game._tick_player_auras_locked(player, player.auras[0]["nextTick"])
            for enemy, (hp, threat) in zip(pack, before):
                # Normalize by actual damage so weaker tank gear and ricochet
                # falloff cannot disguise a missing or doubled threat bonus.
                hit = hp - enemy.hp
                assert hit > 0
                assert enemy.threat[player.id] - threat == pytest.approx(hit * base_threat * multiplier)
                assert enemy.target_id == player.id
        assert player.id not in spare.threat and spare.hp == spare.max_health


@pytest.mark.parametrize("hero", ["warrior", "paladin"])
def test_arena_actual_weapon_and_spell_damage_use_power_and_unified_armor(hero):
    game = PvPGame()
    dd, tank, target = [game.add_player_locked() for _ in range(3)]
    dd.team = tank.team = "blue"
    target.team, target.class_id = "red", "mage"
    target.hp = 5000
    game._preview_stats_locked(target)
    target.stats["armor"] = 100
    attack = "warrior_strike" if hero == "warrior" else "paladin_judgement"
    amounts = []
    for player, role in ((dd, "damage"), (tank, "tank")):
        combat_stats.equip(player, hero, role)
        game._preview_stats_locked(player)
        player.stats["critChance"] = 0
        player.resource = 100
        game._finish_cast_locked(player, attack, target.id, None, False)
        amounts.append(player.damage_dealt)
        for school in ("physical", "fire", "holy", "poison"):
            hp = target.hp
            game._damage_locked(player, target, 40, school, "auto_attack", periodic=school == "poison")
            assert hp - target.hp == pytest.approx(20 * game.damage_multiplier)
    assert 0 < amounts[1] < .65 * amounts[0]


@pytest.mark.parametrize("kind", [MoltenCore, PvPGame])
@pytest.mark.parametrize("hero,ability,point", [
    ("warrior", "warrior_strike", "attack_power"),
    ("paladin", "paladin_judgement", "spell_power"),
    ("deathknight", "deathknight_rune_strike", "attack_power"),
    ("druid", "druid_moonfire", "spell_power"),
])
def test_fixed_build_preserves_starting_hit_and_scales_with_spent_points(kind, hero, ability, point):
    game = kind()
    player = game.add_player_locked()
    combat_stats.equip(player, hero, "damage")
    game._preview_stats_locked(player)
    original = Game().abilities[ability]["effects"][0]
    attack = game.abilities[ability]["effects"][0]

    def raw(effect):
        scale = effect["scaling"]
        return effect["amount"] + scale["coefficient"] * player.stats[scale["stat"]]

    starting = raw(attack)
    assert starting == pytest.approx(raw(original))
    player.build = ["stat:" + point] * 2
    game._preview_stats_locked(player)
    assert raw(attack) > starting


@pytest.mark.parametrize("kind", [MoltenCore, PvPGame])
@pytest.mark.parametrize("hero", ["deathknight", "druid"])
def test_fixed_build_armor_ranks_include_the_stance_bonus_and_survive_cancellation(kind, hero):
    game = kind()
    key = combat_stats.TANK_STANCES[hero]
    armor = []
    for ranks in (0, 2):
        player = game.add_player_locked()
        combat_stats.equip(player, hero, "damage")
        player.build = ["spell:" + key] + ["stat:armor"] * ranks
        game._sync_loadout_locked(player)
        game._preview_stats_locked(player)
        original = player.stats.copy()
        player.resource = original["maxResource"]
        player.hp = original["maxHealth"] * .6
        if kind is PvPGame:
            game._finish_cast_locked(player, key, player.id, None, False)
        else:
            game._finish_cast_locked(player, key, player.id)
        assert combat_stats.is_tank(player)
        assert player.stats["armor"] > original["armor"] * 2
        assert player.stats["attackPower"] < original["attackPower"]
        armor.append(player.stats["armor"])
        tactics.cancel_buff(game, player, key, time.monotonic(), kind is PvPGame)
        assert not combat_stats.is_tank(player)
        assert player.stats == pytest.approx(original)
        assert player.hp == pytest.approx(original["maxHealth"] * .6)
    assert armor[1] == pytest.approx(armor[0] * 1.2)
