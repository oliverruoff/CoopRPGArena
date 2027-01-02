import hashlib
import json

import pytest

from app.game import Game
from app.legacy import TALENTS
from app.molten import MoltenCore
from app.naxx import NaxxGame
from app.pvp_game import PvPGame
from app.raid import RaidGame
from app.spire import SpireGame


KEY = "ab1234cd-" + "7a" * 24


@pytest.fixture
def database(tmp_path, monkeypatch):
    path = tmp_path / "arena" / "profiles.sqlite3"
    monkeypatch.setenv("GAME_PROFILE_DB", str(path))
    return path


async def adventurer(game, class_id="mage"):
    p = await game.add_player()
    await game.handle_message(p.id, {"type": "select_class", "classId": class_id})
    return p


def clear(game):
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    assert game.wave["state"] == "break"


@pytest.mark.asyncio
async def test_profile_creation_after_guest_run_recovery_and_privacy(database):
    game = Game()
    hero = await adventurer(game)
    await game.handle_message(hero.id, {"type": "set_name", "name": "Eira"})
    game._start_match_locked()
    clear(game)
    assert hero.legacy.run.points == 1
    assert not database.exists()
    await game.handle_message(hero.id, {"type": "restart_match"})
    await game.handle_message(hero.id, {"type": "create_profile", "key": KEY, "waves": 9999})
    assert database.exists()
    await game.handle_message(hero.id, {"type": "toggle_talent", "talent": "heart"})
    peer = await adventurer(game)
    mine = await game.snapshot(hero.id)
    theirs = await game.snapshot(peer.id)
    public = await game.snapshot()
    assert mine["legacy"]["waves"] == 1
    assert mine["legacy"]["tag"] == KEY[:8]
    assert "legacy" not in public
    assert KEY[:8] not in json.dumps(theirs)
    assert KEY not in json.dumps(mine)
    assert KEY.encode() not in database.read_bytes()
    assert hero.legacy.digest not in json.dumps(mine)
    assert (await game.add_player(hero.reconnect_token)) is hero
    await game.handle_message(peer.id, {"type": "load_profile", "key": KEY})
    assert not peer.legacy.digest and peer.legacy.error
    await game.handle_message(hero.id, {"type": "logout_profile"})
    assert not hero.legacy.digest and not hero.legacy.journal.waves
    await game.handle_message(peer.id, {"type": "create_profile", "key": KEY})
    assert not peer.legacy.digest  # duplicate creation cannot overwrite saved progress
    game.profiles.db().close()
    returning = Game()
    player = await adventurer(returning)
    await returning.handle_message(player.id, {"type": "load_profile", "key": KEY})
    assert player.name == "Eira"
    assert player.legacy.journal.feats == ["first"]
    assert player.legacy.journal.talents == ["heart"]
    assert player.stats["maxHealth"] == pytest.approx(player.base_stats["maxHealth"] * 1.02)
    assert not player.legacy.run.equipped
    returning.profiles.db().close()


@pytest.mark.asyncio
async def test_old_windstep_profiles_recover_the_point_and_keep_other_talents(database):
    game = Game()
    hero = await adventurer(game)
    await game.handle_message(hero.id, {"type": "create_profile", "key": KEY})
    hero.legacy.journal.waves = 5
    hero.legacy.journal.talents = ["heart", "stride"]
    await game.handle_message(hero.id, {"type": "logout_profile"})
    await game.handle_message(hero.id, {"type": "load_profile", "key": KEY})
    view = (await game.snapshot(hero.id))["legacy"]
    assert view["points"] == 2 and view["talents"] == ["heart"]
    assert "stride" not in view["choices"]
    assert hero.stats["moveSpeed"] == 5
    assert hero.stats["maxHealth"] == pytest.approx(hero.base_stats["maxHealth"] * 1.02)
    await game.handle_message(hero.id, {"type": "toggle_talent", "talent": "stride"})
    await game.handle_message(hero.id, {"type": "toggle_talent", "talent": "eye"})
    assert hero.legacy.journal.talents == ["heart", "eye"]
    game.profiles.db().close()


@pytest.mark.asyncio
async def test_mastery_rebuilds_blessings_and_never_stacks(database):
    game = Game()
    p = await adventurer(game)
    base = dict(p.stats)
    await game.handle_message(p.id, {"type": "toggle_talent", "talent": "heart"})
    assert p.stats == base
    p.legacy.journal.waves = 5000
    for talent in TALENTS:
        await game.handle_message(p.id, {"type": "toggle_talent", "talent": talent})
    assert len(p.legacy.journal.talents) == p.legacy.journal.points == 3
    for _ in range(3):
        await game.handle_message(p.id, {"type": "choose_lobby_upgrade", "upgradeId": "max_health"})
    await game.handle_message(p.id, {"type": "ready", "ready": True})
    assert game.countdown_until
    for _ in range(6):
        await game.handle_message(p.id, {"type": "toggle_talent", "talent": "heart"})
    assert not game.countdown_until and not p.ready
    assert p.stats["maxHealth"] == pytest.approx(base["maxHealth"] * 1.02 * 1.12**3)
    await game.handle_message(p.id, {"type": "reset_lobby_upgrades"})
    assert p.stats["maxHealth"] == pytest.approx(base["maxHealth"] * 1.02)
    preview = dict(p.stats)
    game._start_match_locked()
    await game.handle_message(p.id, {"type": "toggle_talent", "talent": "heart"})
    assert not database.exists()
    await game.handle_message(p.id, {"type": "load_profile", "key": KEY})
    assert p.stats == preview
    assert len(p.legacy.journal.talents) == 3
    assert p.legacy.error and not p.legacy.digest
    game.profiles.db().close()


@pytest.mark.asyncio
async def test_loot_one_slot_replay_and_reset(database, monkeypatch):
    game = Game()
    hero = await adventurer(game, "druid")
    game._start_match_locked()
    spectator = await game.add_player()
    monkeypatch.setattr("app.legacy.random.sample", lambda pool, k: pool[:k])
    clear(game)
    assert not spectator.legacy.run.offers and not spectator.legacy.journal.waves
    assert len(hero.legacy.run.offers) == 2
    await game.handle_message(hero.id, {"type": "equip_relic", "offer": "1:prism"})
    assert not hero.legacy.run.equipped
    game._apply_shapeshift_locked(hero, game.abilities["druid_bear_form"]["effects"][0])
    armor = hero.stats["armor"]
    for _ in range(3):
        await game.handle_message(hero.id, {"type": "equip_relic", "offer": "1:aegis"})
    assert hero.stats["armor"] == pytest.approx(armor + 6)
    assert not hero.legacy.run.offers
    game._clear_shapeshift_locked(hero)
    game._start_wave_locked(3)
    clear(game)
    armor_after = hero.stats["armor"]
    damage = hero.stats["autoAttackDamage"]
    await game.handle_message(hero.id, {"type": "equip_relic", "offer": "1:fang"})
    assert hero.legacy.run.equipped["id"] == "aegis"  # stale choice
    await game.handle_message(hero.id, {"type": "equip_relic", "offer": "3:fang"})
    assert hero.stats["armor"] == pytest.approx(armor_after - 6)
    assert hero.stats["autoAttackDamage"] == pytest.approx(damage + 2)
    assert hero.legacy.journal.collection == ["aegis", "fang"]
    await game.handle_message(hero.id, {"type": "restart_match"})
    assert not hero.legacy.run.equipped
    await game.handle_message(hero.id, {"type": "select_class", "classId": "druid"})
    assert hero.stats == hero.base_stats


@pytest.mark.asyncio
async def test_party_boss_awards_once_and_bank_immediately(database):
    game = Game()
    party = [await adventurer(game, name) for name in ("warrior", "priest", "hunter")]
    await game.handle_message(party[1].id, {"type": "create_profile", "key": KEY})
    game._start_match_locked()
    game.enemies.clear()
    game._start_wave_locked(5)
    party[1].healing_done = 300
    party[2].deaths = 1
    boss_id = next(e.id for e in game.enemies.values() if e.boss)
    game.spawn_enemy_locked("goblin")
    game._kill_enemy_locked(boss_id)
    assert not party[0].legacy.journal.bosses
    clear(game)
    game._kill_enemy_locked(boss_id)
    for p in party:
        assert p.legacy.journal.waves == 1
        assert p.legacy.journal.bosses == 1
        assert {"party", "first", "boss"} <= set(p.legacy.journal.feats)
        assert p.legacy.run.offers[0]["tier"] == 2
    assert "unbroken" not in party[2].legacy.journal.feats
    assert "mender" in party[1].legacy.journal.feats
    game.profiles.db().close()
    returning = Game()
    p = await adventurer(returning)
    await returning.handle_message(p.id, {"type": "load_profile", "key": KEY})
    assert p.legacy.journal == party[1].legacy.journal
    assert not p.legacy.run.offers
    returning.profiles.db().close()


@pytest.mark.asyncio
async def test_bad_keys_and_unavailable_store_do_not_interrupt_combat(database):
    game = Game()
    p = await adventurer(game)
    for key in ("", "short", 0, None, {}, KEY + "!", "?" * 57):
        await game.handle_message(p.id, {"type": "create_profile", "key": key})
        assert p.legacy.error and not p.legacy.digest
    assert not database.exists()
    database.parent.touch()
    await game.handle_message(p.id, {"type": "create_profile", "key": KEY})
    assert p.legacy.error and not p.legacy.digest
    database.parent.unlink()
    await game.handle_message(p.id, {"type": "create_profile", "key": KEY})
    assert p.legacy.digest and not p.legacy.error
    game.profiles.db().execute("PRAGMA query_only=ON")
    game._start_match_locked()
    clear(game)
    assert p.legacy.journal.waves == 1 and p.legacy.error
    game.profiles.db().close()


@pytest.mark.asyncio
async def test_six_seats_and_reconnect_in_full_coop_lobby(database):
    game = Game()
    party = [await adventurer(game) for _ in range(6)]
    with pytest.raises(ValueError, match="Lobby is full"):
        await game.add_player()
    assert await game.add_player(party[-1].reconnect_token) is party[-1]
    game._start_match_locked()
    assert game.match_state == "running"
    assert all(not p.spectator and p.hp > 0 for p in party)
    assert (await game.add_player()).spectator
    game.profiles.db().close()


@pytest.mark.asyncio
async def test_spectators_can_claim_only_available_lobby_seats(database):
    game = Game()
    party = [await adventurer(game) for _ in range(5)]
    game._start_match_locked()
    first = await game.add_player()
    second = await game.add_player()
    await game.handle_message(first.id, {"type": "join_party"})
    assert first.spectator  # no mid-wave entry
    for hero in party:
        hero.dead = True
    game._check_end_states_locked()
    await game.handle_message(party[0].id, {"type": "restart_match"})
    assert (await game.snapshot(first.id))["legacy"]["partySeats"] == 1
    await game.handle_message(first.id, {"type": "create_profile", "key": KEY})
    for hero in party:
        await game.handle_message(hero.id, {"type": "select_class", "classId": "warrior"})
        for _ in range(3):
            await game.handle_message(hero.id, {"type": "choose_lobby_upgrade", "upgradeId": "armor"})
        await game.handle_message(hero.id, {"type": "ready", "ready": True})
    assert game.countdown_until
    await game.handle_message(first.id, {"type": "join_party"})
    assert first.legacy.digest and first.was_active and not first.spectator
    assert not game.countdown_until
    await game.handle_message(second.id, {"type": "join_party"})
    assert second.spectator and (await game.snapshot(second.id))["legacy"]["partySeats"] == 0
    await game.handle_message(second.id, {"type": "load_profile", "key": KEY, "talents": ["heart"]})
    assert not second.legacy.digest and not second.legacy.journal.talents
    await game.remove_player(party[1].id)
    assert (await game.snapshot(second.id))["legacy"]["partySeats"] == 1
    await game.handle_message(second.id, {"type": "join_party"})
    assert second.was_active and not second.spectator
    game.profiles.db().close()


@pytest.mark.asyncio
async def test_manual_restart_does_not_promote_more_than_six_heroes(database):
    game = Game()
    hero = await adventurer(game)
    game._start_match_locked()
    spectators = [await game.add_player() for _ in range(6)]
    await game.handle_message(hero.id, {"type": "restart_match"})
    assert sum(not p.spectator for p in game.players.values()) == 6
    assert spectators[-1].spectator
    assert not database.exists()


@pytest.mark.asyncio
async def test_old_journal_key_can_add_arena_settings_without_losing_progress(database):
    arena = PvPGame()
    digest = hashlib.sha256(KEY.encode()).hexdigest()
    original = {"name": "Eira", "waves": 7, "feats": ["first"], "talents": ["heart"]}
    with arena.profiles.db() as db:
        db.execute("INSERT INTO profiles VALUES (?,?)", (digest, json.dumps(original)))
    fighter = await arena.add_player()
    await arena.handle_message(fighter.id, {"type": "load_profile", "key": KEY})
    assert fighter.name == "Eira" and fighter.wins == 0
    assert fighter.legacy.journal.preferences is None
    prefs = {"settings": {"master": 35}, "builds": {}}
    await arena.handle_message(fighter.id, {"type": "save_preferences", "preferences": prefs})
    await arena.handle_message(fighter.id, {"type": "logout_profile"})

    game = Game(arena.profiles)
    hero = await adventurer(game)
    await game.handle_message(hero.id, {"type": "load_profile", "key": KEY})
    journal = hero.legacy.journal
    assert journal.preferences == prefs and journal.waves == 7
    assert journal.talents == ["heart"] and journal.feats == ["first"]
    game.profiles.db().close()


@pytest.mark.asyncio
async def test_one_token_preserves_pve_progress_and_pvp_wins_across_restarts(database):
    game = Game()
    hero = await adventurer(game)
    hero.legacy.journal.waves = 5
    await game.handle_message(hero.id, {"type": "toggle_talent", "talent": "heart"})
    await game.handle_message(hero.id, {"type": "set_name", "name": "Eira"})
    await game.handle_message(hero.id, {"type": "create_profile", "key": KEY})
    arena = PvPGame(game.profiles)
    fighter = await arena.add_player()
    await arena.handle_message(fighter.id, {"type": "select_class", "classId": "mage"})
    base = dict(fighter.stats)
    await arena.handle_message(fighter.id, {"type": "load_profile", "key": KEY})
    assert not fighter.legacy.digest and "another tab" in fighter.legacy.error
    await game.remove_player(hero.id)
    await arena.handle_message(fighter.id, {"type": "load_profile", "key": KEY})
    assert fighter.name == "Eira" and fighter.legacy.journal.talents == ["heart"]
    assert fighter.stats == base  # Mastery never enters the arena.
    await arena.handle_message(fighter.id, {"type": "set_name", "name": "Eira II"})
    prefs = {
        "settings": {"master": 35, "arcHud": True},
        "builds": {"mage": [{"name": "Frost", "build": ["spell:mage_frostbolt", "stat:armor"],
                             "abilitySlots": {"mage_frostbolt": 12}}]},
    }
    await arena.handle_message(fighter.id, {"type": "save_preferences", "preferences": prefs})
    assert not fighter.legacy.error
    fighter.team = "blue"
    arena.match_state = "running"
    arena._check_winner_locked()
    assert fighter.wins == 1
    arena.profiles.db().close()

    restarted = Game()
    player = await adventurer(restarted)
    await restarted.handle_message(player.id, {"type": "load_profile", "key": KEY})
    assert player.name == "Eira II"
    assert player.legacy.journal.pvp_wins == 1
    assert player.legacy.journal.waves == 5 and player.legacy.journal.talents == ["heart"]
    assert player.legacy.journal.preferences == prefs
    assert player.stats["maxHealth"] == pytest.approx(player.base_stats["maxHealth"] * 1.02)
    restarted.profiles.db().close()


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [RaidGame, NaxxGame, SpireGame])
async def test_raid_shares_profile_and_builds_but_not_mastery_or_relics(database, kind):
    game = Game()
    hero = await adventurer(game)
    hero.legacy.journal.waves = 5
    await game.handle_message(hero.id, {"type": "toggle_talent", "talent": "heart"})
    prefs = {"settings": {"music": 35}, "builds": {
        "mage": [{"name": "Fire", "build": ["spell:mage_fireball"], "abilitySlots": {"mage_fireball": 4}}]
    }}
    await game.handle_message(hero.id, {"type": "create_profile", "key": KEY, "preferences": prefs})
    raid = kind(game.profiles)
    player = await adventurer(raid)
    await raid.handle_message(player.id, {"type": "load_profile", "key": KEY})
    assert "another tab" in player.legacy.error
    await game.remove_player(hero.id)
    await raid.handle_message(player.id, {"type": "load_profile", "key": KEY})
    assert player.legacy.digest and player.legacy.journal.preferences == prefs
    await raid.handle_message(player.id, {"type": "toggle_talent", "talent": "heart"})
    assert player.stats == player.base_stats and player.legacy.journal.talents == ["heart"]

    await raid.handle_message(player.id, {"type": "quick_build"})
    raid._start_match_locked()
    await raid.debug_action("raid_room", {"stage": "gate"})
    assert player.legacy.run.waves == 1
    assert not player.legacy.run.offers and player.legacy.run.equipped is None
    await raid.handle_message(player.id, {"type": "set_name", "name": "Eira"})
    edited = {**prefs, "settings": {"music": 15}}
    await raid.handle_message(player.id, {"type": "save_preferences", "preferences": edited})
    await raid.handle_message(player.id, {"type": "restart_match"})
    await raid.remove_player(player.id)

    arena = PvPGame(game.profiles)
    fighter = await adventurer(arena)
    await arena.handle_message(fighter.id, {"type": "load_profile", "key": KEY})
    journal = fighter.legacy.journal
    assert fighter.name == "Eira" and journal.preferences == edited
    assert journal.waves == 5 and not journal.bosses and journal.talents == ["heart"]
    assert not journal.feats and not journal.collection
    game.profiles.db().close()


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [MoltenCore, NaxxGame, SpireGame])
async def test_raid_boss_and_retry_preserve_build_and_reject_wave_relics(kind):
    raid = kind()
    hero = await adventurer(raid)
    await raid.handle_message(hero.id, {"type": "quick_build"})
    raid._start_match_locked()
    stats = hero.stats.copy()
    await raid.debug_action("raid_room", {"room": 1, "stage": "boss"})
    for enemy in list(raid.enemies.values()):
        raid._kill_enemy_locked(enemy.id, hero.id)
    assert raid.stage == "gate" and hero.legacy.run.waves == 1

    async def verify_no_relic():
        await raid.handle_message(hero.id, {"type": "equip_relic", "offer": "1:aegis"})
        view = await raid.snapshot(hero.id)
        assert not hero.legacy.run.offers and hero.legacy.run.equipped is None
        assert not view["legacy"].get("offers") and not view["legacy"].get("equipped")
        assert not view["players"][hero.id].get("relic")
        assert "reward" not in view["raid"]
        assert hero.stats == stats and not hero.legacy.journal.collection

    await verify_no_relic()
    await raid.debug_action("raid_room", {"room": 2})
    hero.hp, hero.dead = 0, True
    raid._check_end_states_locked()
    assert raid.match_state == "defeat"
    await raid.handle_message(hero.id, {"type": "raid_retry"})
    assert raid.match_state == "running" and not hero.dead
    assert hero.legacy.run.waves == 1
    await verify_no_relic()

    # Even a stale server-side offer left over from a wave must not make
    # a replayed equip request valid in a raid.
    hero.legacy.run.offers = [{"id": "aegis", "tier": 1, "offer": "1:aegis"}]
    assert not hero.legacy.equip(hero, "1:aegis")
    await raid.handle_message(hero.id, {"type": "equip_relic", "offer": "1:aegis"})
    assert hero.legacy.run.equipped is None and hero.stats == stats


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, RaidGame, PvPGame])
async def test_mid_match_profile_actions_preserve_combat_and_rejoin(database, kind):
    game = kind()
    owner, guest = await adventurer(game), await adventurer(game)
    if kind is PvPGame:
        for fighter, team in ((owner, "blue"), (guest, "red")):
            fighter.team = team
            await game.handle_message(fighter.id, {"type": "quick_build"})
            fighter.ready = True
    elif kind is RaidGame:
        for fighter in (owner, guest):
            await game.handle_message(fighter.id, {"type": "quick_build"})
    game._start_match_locked()
    assert game.match_state == "running"
    if kind is Game:
        clear(game)
        offer = guest.legacy.run.offers[0]
        await game.handle_message(guest.id, {"type": "equip_relic", "offer": offer["offer"]})
    elif kind is RaidGame:
        await game.debug_action("raid_room", {"stage": "gate"})
        assert not guest.legacy.run.offers
    guest.hp -= 10
    before = (guest.hp, guest.stats.copy(), guest.ability_slots.copy(), guest.ready, guest.legacy.run.equipped)
    prefs = {"settings": {"voice": 50}, "builds": {}}
    await game.handle_message(owner.id, {"type": "create_profile", "key": KEY, "preferences": prefs})
    assert owner.legacy.digest and owner.legacy.journal.waves == int(kind is Game)
    await game.handle_message(owner.id, {"type": "logout_profile"})
    assert owner.legacy.digest
    await game.remove_player(owner.id)
    assert await game.add_player(owner.reconnect_token) is owner
    assert owner.legacy.digest and owner.legacy.journal.preferences == prefs

    other = Game(game.profiles)
    saved = await adventurer(other)
    saved.legacy.journal.waves = 5
    await other.handle_message(saved.id, {"type": "toggle_talent", "talent": "heart"})
    other_key = "def09876-" + "bc" * 24
    await other.handle_message(saved.id, {"type": "create_profile", "key": other_key})
    await other.remove_player(saved.id)
    await game.handle_message(guest.id, {"type": "load_profile", "key": other_key})
    assert guest.legacy.digest and guest.legacy.journal.talents == ["heart"]
    assert game.match_state == "running"
    assert (guest.hp, guest.stats, guest.ability_slots, guest.ready, guest.legacy.run.equipped) == before
    game.profiles.db().close()


@pytest.mark.asyncio
async def test_browser_data_cannot_inject_progress_or_malformed_presets(database):
    game = PvPGame()
    player = await game.add_player()
    preferences = {"builds": {}, "settings": {"music": 35, "autoWalk": True, "performanceMeter": True, "motion": False,
                                                  "gear": True, "world": False, "runes": True}}
    await game.handle_message(player.id, {"type": "create_profile", "key": KEY, "preferences": preferences,
                                          "wins": 999, "waves": 999})
    assert player.legacy.digest
    for bad in (None, [], {"waves": 5}, {**preferences, "pvp_wins": 99},
                {**preferences, "settings": {"music": 101}},
                {**preferences, "settings": {"autoWalk": "false"}},
                {**preferences, "builds": {"fake": []}},
                {**preferences, "builds": {"mage": [{"name": "a", "build": ["spell:a"], "abilitySlots": {"a": 0}}]}}):
        await game.handle_message(player.id, {"type": "save_preferences", "preferences": bad})
        assert player.legacy.error and player.legacy.journal.preferences == preferences
    assert player.wins == player.legacy.journal.waves == 0
    await game.handle_message(player.id, {"type": "logout_profile"})
    assert not player.legacy.digest and player.legacy.journal.preferences is None
    game.profiles.db().close()
