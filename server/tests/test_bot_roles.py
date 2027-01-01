"""Specialist bots use the same skills, points, targets and team rules as players."""
import random
import time
from types import SimpleNamespace

import pytest

from app import bot_roles, bots, tactics
from app.game import Game
from app.pvp_game import BUILD_POINTS, MAX_PVP_SPELLS, PvPGame
from app.raid import RaidGame
from app.spire import SpireGame


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])
    return now


def lobby(kind):
    game = kind()
    human = game.add_player_locked()
    human.class_id = "hunter"
    if kind is PvPGame:
        game._equip_kit_locked(human)
        game._choose_arena_locked("skyreach")
    return game, human


def test_frost_tank_saves_long_range_grip_to_disrupt_healing():
    game, _ = lobby(PvPGame)
    tank = game._add_bot_locked("blue", "deathknight", "Tank", True, "tank")
    healer = game._add_bot_locked("red", "priest", "Healer", True, "healer")
    fighter = game._add_bot_locked("red", "rogue", "Rogue", True, "damage")
    tank.bond.presence = "frost"
    assert bots.role_priority(game, tank, healer, True) > bots.role_priority(game, tank, fighter, True)
    assert "death_grip" not in bots.actions(tank, healer, 14, None, True)
    assert "death_grip" in bots.actions(tank, healer, 8, None, True)
    assert "death_grip" in bots.actions(tank, fighter, 14, None, True)
    healer.casting = {"abilityId": "priest_heal"}
    assert "death_grip" in bots.actions(tank, healer, 14, None, True)


async def recruit(game, human, hero, role, side="ally"):
    await game.handle_message(human.id, dict(type="add_training_bot", side=side, classId=hero, botRole=role))
    return list(game.players.values())[-1]


def start(game, human):
    if isinstance(game, (RaidGame, SpireGame)):
        game._equip_kit_locked(human)
    human.ready = True
    game._start_match_locked()
    assert game.match_state == "running"
    if isinstance(game, PvPGame):
        game.gates_open_at = 0
    else:
        game.map_objects.clear()
        game.enemies.clear()
    for player in game.players.values():
        player.x = player.z = 0


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,room,key", [(RaidGame, 10, "boss_magma_blast"), (SpireGame, 15, "boss_spire_moon")])
@pytest.mark.parametrize("hero,skill", [("warrior", "charge"), ("druid", "wild_charge"), ("rogue", "shadowstep")])
async def test_melee_bots_wait_to_dash_until_a_lethal_warning_clears(kind, room, key, hero, skill, clock):
    game, human = lobby(kind)
    bot = await recruit(game, human, hero, "damage")
    start(game, human)
    await game.debug_action("raid_room", dict(room=room, stage="boss"))
    boss, = game.enemies.values()
    # Keep the near rim of either boss at the same dash distance.
    boss.phase, boss.x, boss.z = 3, 0, 1 + boss.hit_radius
    human.z = 0
    bot.x, bot.z = 0, -6.5
    ability = hero + "_" + skill
    bot.abilities, bot.ability_slots = [ability], {ability: 1}
    bot.pending_upgrades = []
    if hero == "druid":
        bot.shapeshift_form = "cat"
    game._start_enemy_cast_locked(boss, human, key, clock[0])
    clock[0] += 3.95
    bots.drive(game, bot, clock[0], False)
    assert not bot.charge and ability not in bot.cooldowns
    if kind is RaidGame:
        # Magma Blast erupts first. The returning ring still covers the new target.
        boss.z = -12 - boss.hit_radius
        clock[0] += .3
        game._resolve_warnings_locked(clock[0])
        assert len(game.ground_effects) == 1
        bots.drive(game, bot, clock[0], False)
        assert not bot.charge and ability not in bot.cooldowns
    game._interrupt_enemy_locked(boss)
    clock[0] += .3
    bots.drive(game, bot, clock[0], False)
    assert bot.charge or ability in bot.cooldowns


@pytest.mark.asyncio
async def test_warrior_avoids_charging_across_a_lethal_beam_to_a_safe_target(clock):
    game, human = lobby(SpireGame)
    bot = await recruit(game, human, "warrior", "tank")
    start(game, human)
    # One vertical beam remains between the tank and its ally.
    bot.x, human.x = -6, 6
    game.ground_effects = [dict(lethal=True, x=0, z=20, fromX=0, fromZ=-20, radius=2.6)]
    assert bots.unsafe_dash(game, bot, human)
    human.x = -12
    assert not bots.unsafe_dash(game, bot, human)


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, RaidGame, PvPGame])
async def test_bot_roles_default_to_balanced_and_can_only_change_for_valid_lobby_bots(kind):
    game, human = lobby(kind)
    await game.handle_message(human.id, dict(type="add_training_bot", classId="warrior"))
    bot = list(game.players.values())[-1]
    original = bot.stats.copy()
    assert game._snapshot_locked()["players"][bot.id]["botRole"] == "balanced"
    for hero, role in (("hunter", "healer"), ("mage", "tank"), ("random", []), ("mage", "invalid")):
        await recruit(game, human, hero, role)
    assert len(game.players) == 2
    message = dict(type="set_bot_role", botId=bot.id, botRole="tank")
    for target, role in ((human.id, "damage"), ([], "tank"), (bot.id, "healer"), (bot.id, {})):
        await game.handle_message(human.id, dict(message, botId=target, botRole=role))
    human.spectator = True
    await game.handle_message(human.id, message)
    assert human.bot_role == bot.bot_role == "balanced" and bot.stats == original
    human.spectator = False
    await game.handle_message(human.id, message)
    assert bot.ready and bot.bot_role == "tank" and bot.stats != original
    assert game._snapshot_locked(include_static=False)["players"][bot.id]["botRole"] == "tank"
    start(game, human)
    await game.handle_message(human.id, dict(message, botRole="damage"))
    assert bot.bot_role == "tank"


@pytest.mark.asyncio
async def test_specialist_kits_use_only_legal_arena_builds_and_normal_lobby_points():
    arena, player = lobby(PvPGame)
    coop, leader = lobby(Game)
    for role, kits in bot_roles.KITS.items():
        for hero in kits:
            bot = await recruit(arena, player, hero, role)
            assert arena._valid_build_locked(bot) and len(bot.build) == BUILD_POINTS
            assert len(bot.ability_slots) == MAX_PVP_SPELLS
            assert all(arena._choice_available_locked(bot, choice) for choice in bot.build)
            assert set(bot.ability_slots.values()) == set(range(1, MAX_PVP_SPELLS + 1))
            companion = await recruit(coop, leader, hero, role)
            assert len(companion.lobby_upgrades) == 3 and companion.lobby_upgrade_points == 0
    assert len(arena.players) == len(coop.players) == 19


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,ffa", [(Game, False), (RaidGame, False), (PvPGame, False), (PvPGame, True)])
async def test_random_roles_restrict_the_roll_on_change_and_rematch(kind, ffa, monkeypatch):
    game, human = lobby(kind)
    if ffa:
        await game.handle_message(human.id, dict(type="select_mode", mode="ffa"))
    pool = {"priest", "shaman", "druid", "paladin"}
    rolls = iter(("priest", "warrior", "deathknight", "druid"))

    def choose(heroes):
        assert set(heroes) == pool
        return next(rolls)

    monkeypatch.setattr(bot_roles, "random", SimpleNamespace(choice=choose))
    bot = await recruit(game, human, "random", "healer", "enemy")
    assert bot.class_id == "priest" and bot.random_class
    pool = {"warrior", "paladin", "deathknight", "druid"}
    await game.handle_message(human.id, dict(type="set_bot_role", botId=bot.id, botRole="tank"))
    assert bot.class_id == "warrior" and bot.bot_role == "tank" and bot.random_class
    for hero in ("deathknight", "druid"):
        human.class_id = "hunter"
        start(game, human)
        assert bot.class_id == hero and bot.bot_role == "tank"
        if kind is PvPGame:
            assert bot.team == (bot.id if ffa else "red") and game._valid_build_locked(bot)
            assert bot.abilities[0] == ("deathknight_frost_presence" if hero == "deathknight" else "druid_bear_form")
            game._restart_lobby_locked()
        elif kind is RaidGame:
            assert game._valid_build_locked(bot) and not bot.lobby_upgrades
            game._restart_to_lobby_locked()
        else:
            assert {u["id"] for u in bot.lobby_upgrades} == {"max_health", "armor", "cooldown_reduction"}
            game._restart_to_lobby_locked()


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, RaidGame])
async def test_pve_tank_peels_for_its_healer_and_damage_finishes_the_other_target(kind, clock):
    game, human = lobby(kind)
    tank = await recruit(game, human, "warrior", "tank")
    damage = await recruit(game, human, "warrior", "damage")
    healer = await recruit(game, human, "shaman", "healer")
    start(game, human)
    for bot, expected in ((tank, "warrior_taunting_blow"), (damage, "warrior_charge"),
                          (healer, "shaman_healing_wave")):
        if not bot.pending_upgrades:
            game._give_xp_locked(bot, 100)
        bots.upgrade(game, bot)
        assert expected in bot.abilities
    guard = "mc_11659" if kind is RaidGame else "brute"
    threat = game.spawn_enemy_locked(guard, dict(x=2, z=0))
    threat.alerted, threat.target_id, threat.threat[healer.id] = True, healer.id, 1000
    wounded = game.spawn_enemy_locked(guard, dict(x=-1, z=0))
    wounded.alerted, wounded.target_id, wounded.hp = True, tank.id, wounded.max_health * .2
    tank.resource = 100
    bots.drive(game, tank, clock[0], False)
    assert tank.target_id == threat.id and threat.target_id == tank.id
    assert threat.threat[tank.id] > 1000 and "warrior_taunting_blow" in tank.cooldowns
    bots.drive(game, damage, clock[0], False)
    assert damage.target_id == wounded.id
    tank.hp *= .8
    bots.drive(game, healer, clock[0], False)
    if kind is RaidGame:
        # The complete healer kit starts with a nearby Healing Stream Totem.
        assert healer.ally_target_id == tank.id and "shaman_healing_stream_totem" in healer.cooldowns
        clock[0] = healer.global_cooldown_until
        bots.drive(game, healer, clock[0], False)
    assert healer.ally_target_id == tank.id and healer.casting["abilityId"] == "shaman_healing_wave"


def choose_druid_path(monkeypatch, form):
    choose = random.choice
    monkeypatch.setattr(random, "choice", lambda pool: form if pool == ("cat", "owl") else choose(pool))


@pytest.mark.asyncio
@pytest.mark.parametrize("role,form,attack", [
    ("tank", "bear", "druid_bear_bash"), ("damage", "cat", "druid_maim"), ("balanced", "cat", "druid_maim"),
])
@pytest.mark.parametrize("kind", [RaidGame, PvPGame])
async def test_druid_bot_uses_temporary_form_slots(kind, role, form, attack, clock, monkeypatch):
    game, human = lobby(kind)
    choose_druid_path(monkeypatch, "cat")
    druid = await recruit(game, human, "druid", role, "enemy")
    start(game, human)
    arena = kind is PvPGame
    foe = human if arena else game.spawn_enemy_locked("mc_11658", dict(x=1, z=0))
    foe.x = 1
    bots.drive(game, druid, clock[0], arena)
    assert druid.shapeshift_form == form
    clock[0] = druid.global_cooldown_until
    bots.drive(game, druid, clock[0], arena)
    assert attack in druid.cooldowns and foe.hp < (foe.stats["maxHealth"] if arena else foe.max_health)


@pytest.mark.asyncio
@pytest.mark.parametrize("role", ["balanced", "damage"])
@pytest.mark.parametrize("kind", [RaidGame, PvPGame])
async def test_owl_keeps_range_and_casts_starfire_between_moonfires(kind, role, clock, monkeypatch):
    game, human = lobby(kind)
    choose_druid_path(monkeypatch, "owl")
    druid = await recruit(game, human, "druid", role, "enemy")
    assert game._valid_build_locked(druid) and druid.build.count("stat:spell_power") == 2
    start(game, human)
    arena = kind is PvPGame
    foe = human if arena else game.spawn_enemy_locked("mc_11658", dict(x=10, z=0))
    foe.x = 10
    if arena:
        game.gates_open_at = clock[0] + 1
    bots.drive(game, druid, clock[0], arena)
    assert druid.shapeshift_form == "owl"
    druid.hp *= .3
    clock[0] = druid.global_cooldown_until
    bots.drive(game, druid, clock[0], arena)
    assert "druid_moonfire" in druid.cooldowns and not druid.input and not druid.ally_target_id
    clock[0] = druid.global_cooldown_until
    bots.drive(game, druid, clock[0], arena)
    assert druid.casting["abilityId"] == "druid_starfire" and druid.casting["targetId"] == foe.id


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, RaidGame, PvPGame])
async def test_tree_healer_uses_bloom_and_returns_to_offense_after_losing_party(kind, clock):
    game, human = lobby(kind)
    druid = await recruit(game, human, "druid", "healer")
    arena = kind is PvPGame
    if arena:
        foe = await recruit(game, human, "warrior", "damage", "enemy")
    start(game, human)
    if not arena:
        foe = game.spawn_enemy_locked("brute" if kind is Game else "mc_11658", dict(x=8, z=0))
    if kind is Game:
        game._give_xp_locked(druid, game._level_xp(1))
    foe.x, human.x = 8, 10
    bots.drive(game, druid, clock[0], arena)
    assert druid.shapeshift_form == "tree"
    if kind is Game:
        assert set(druid.abilities) == {"druid_moonfire", "druid_tree_form"}
    human.hp *= .4
    clock[0] = druid.global_cooldown_until
    bots.drive(game, druid, clock[0], arena)
    assert druid.casting["abilityId"] == "druid_bloom" and druid.casting["targetId"] == human.id
    clock[0] = druid.casting["endAt"]
    before = human.hp
    if arena:
        game._tick_player_locked(druid, clock[0], .05)
    else:
        Game._tick_players_locked(game, clock[0], .05)
    assert human.hp > before
    human.dead = True
    clock[0] += 1
    bots.drive(game, druid, clock[0], arena)
    assert druid.shapeshift_form is None
    clock[0] = druid.global_cooldown_until
    bots.drive(game, druid, clock[0], arena)
    assert "druid_moonfire" in druid.cooldowns and druid.target_id == foe.id


@pytest.mark.asyncio
@pytest.mark.parametrize("role", ["balanced", "damage"])
@pytest.mark.parametrize("form,power", [("owl", "spell_power"), ("cat", "attack_power")])
async def test_wave_druid_keeps_lobby_strategy_across_level_ups(role, form, power, monkeypatch):
    game, human = lobby(Game)
    with monkeypatch.context() as patch:
        choose_druid_path(patch, form)
        bot = await recruit(game, human, "druid", role)
    assert power in {item["id"] for item in bot.lobby_upgrades}
    choose_druid_path(monkeypatch, "owl" if form == "cat" else "cat")
    start(game, human)
    for level in range(1, 11):
        game._give_xp_locked(bot, game._level_xp(level))
        bots.upgrade(game, bot)
    assert bot.abilities[1] == f"druid_{form}_form"
    assert ("druid_rake" in bot.abilities) == (form == "cat")
    assert ("druid_owl_form" in bot.abilities) == (form == "owl")
    if form == "owl":
        assert set(bot.abilities) == {"druid_moonfire", "druid_owl_form", "druid_starfall"}


@pytest.mark.parametrize("form,attack", [("owl", "druid_starfire"), ("cat", "druid_maim")])
def test_wave_mirror_uses_copied_druid_form_and_bonus_spell(form, attack, clock):
    game, hero = lobby(Game)
    hero.class_id = "druid"
    start(game, hero)
    game._give_xp_locked(hero, game._level_xp(1))
    game._choose_upgrade_locked(hero, f"learn:druid_{form}_form")
    game._start_wave_locked(6)
    mirror, = game.enemies.values()
    mirror.x, mirror.z = 1, 0
    clock[0] += 1
    bots.drive(game.duel, mirror, clock[0], True)
    assert mirror.shapeshift_form == form and mirror.druid_strategy is None
    mirror.cooldowns["druid_moonfire"] = clock[0] + 10
    clock[0] = mirror.global_cooldown_until
    bots.drive(game.duel, mirror, clock[0], True)
    if form == "owl":
        assert mirror.casting["abilityId"] == attack
    else:
        assert attack in mirror.cooldowns


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [RaidGame, PvPGame])
@pytest.mark.parametrize("gap", [7, 9])
async def test_shaman_weights_chain_heal_by_distance_between_wounded_allies(kind, gap, clock):
    game, human = lobby(kind)
    healer = await recruit(game, human, "shaman", "healer")
    other = await recruit(game, human, "warrior", "damage")
    if kind is PvPGame:
        await recruit(game, human, "warrior", "tank", "enemy")
    start(game, human)
    human.x, other.x = 9, 9 - gap
    human.hp *= .7
    other.hp *= .8
    bots.drive(game, healer, clock[0], kind is PvPGame)
    assert healer.ally_target_id == human.id
    assert healer.casting["abilityId"] == (tactics.CHAIN_HEAL if gap <= 8 else "shaman_healing_wave")


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [RaidGame, PvPGame])
async def test_paladin_healer_shocks_a_wounded_ally_while_tracking_an_enemy(kind, clock):
    game, human = lobby(kind)
    healer = await recruit(game, human, "paladin", "healer")
    if kind is PvPGame:
        foe = await recruit(game, human, "warrior", "tank", "enemy")
    start(game, human)
    if kind is RaidGame:
        foe = game.spawn_enemy_locked("mc_11658", dict(x=4, z=0))
    foe.x, human.x = 4, 9
    human.hp *= .4
    before = human.hp, foe.hp
    bots.drive(game, healer, clock[0], kind is PvPGame)
    assert healer.ally_target_id == human.id and healer.target_id == foe.id
    assert "paladin_holy_shock" in healer.cooldowns and not healer.casting
    assert human.hp > before[0] and foe.hp == before[1]
    clock[0] = healer.global_cooldown_until
    human.hp *= .7
    bots.drive(game, healer, clock[0], kind is PvPGame)
    assert healer.casting["abilityId"] == "paladin_flash_of_light"


@pytest.mark.asyncio
async def test_paladin_tank_uses_shield_for_ordered_pull_then_consecrates_in_melee(clock):
    game, human = lobby(RaidGame)
    tank = await recruit(game, human, "paladin", "tank")
    start(game, human)
    foe = game.spawn_enemy_locked("mc_11658", dict(x=14, z=0))
    await game.handle_message(human.id, dict(type="raid_pull", target=foe.id))
    for _ in range(2):
        clock[0] += .05
        game._tick_players_locked(clock[0], .05)
    assert game._target_distance(tank, foe) > 10
    assert "paladin_avengers_shield" in tank.cooldowns and foe.threat[tank.id] > 0
    foe.x = 2
    # A missing blessing may consume one global cooldown before the attack.
    for _ in range(2):
        clock[0] = tank.global_cooldown_until
        bots.drive(game, tank, clock[0], False)
    assert "paladin_consecration" in tank.cooldowns


@pytest.mark.asyncio
async def test_pvp_healer_restores_ally_tank_intervenes_and_damage_favors_enemy_healer(clock):
    game, human = lobby(PvPGame)
    healer = await recruit(game, human, "priest", "healer")
    tank = await recruit(game, human, "warrior", "tank")
    damage = await recruit(game, human, "priest", "damage")
    rogue = await recruit(game, human, "rogue", "damage", "enemy")
    opposing = await recruit(game, human, "druid", "healer", "enemy")
    start(game, human)
    human.hp *= .5
    rogue.x, opposing.x, human.x = 4, 8, 3
    rogue.target_id = human.id
    tank.resource = 50
    bots.drive(game, tank, clock[0], True)
    assert tank.target_id == rogue.id and tactics.active(human, tactics.INTERVENE, clock[0])
    bots.drive(game, healer, clock[0], True)
    assert healer.ally_target_id == human.id and human.shield > 0
    bots.drive(game, damage, clock[0], True)
    assert damage.target_id == opposing.id and damage.ally_target_id is None
    assert "priest_vampiric_embrace" in damage.cooldowns
    clock[0] = healer.global_cooldown_until
    bots.drive(game, damage, clock[0], True)
    assert "priest_shadow_word_pain" in damage.cooldowns
    bots.drive(game, healer, clock[0], True)
    assert healer.casting["targetId"] == human.id and healer.casting["abilityId"] == "priest_heal"
    before = human.hp
    clock[0] = healer.casting["endAt"]
    game._tick_player_locked(healer, clock[0], .05)
    assert human.hp > before


@pytest.mark.asyncio
@pytest.mark.parametrize("hero", ["paladin", "druid"])
async def test_ffa_healer_fights_and_can_only_heal_itself(clock, hero):
    game, human = lobby(PvPGame)
    await game.handle_message(human.id, dict(type="select_mode", mode="ffa"))
    healer = await recruit(game, human, hero, "healer")
    start(game, human)
    human.x, human.hp = 5, 1
    bots.drive(game, healer, clock[0], True)
    assert healer.target_id == human.id and healer.ally_target_id != human.id
    if hero == "druid":
        assert healer.shapeshift_form is None and "druid_starfall" in healer.cooldowns
    healer.hp *= .4
    clock[0] += 2
    bots.drive(game, healer, clock[0], True)
    assert healer.ally_target_id == healer.id and human.hp == 1
