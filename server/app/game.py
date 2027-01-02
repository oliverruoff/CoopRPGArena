from __future__ import annotations

import asyncio
import json
import math
import random
import secrets
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import bot_roles, bots, combat_stats, end_match, wave_bosses, wave_events, wave_pickups
from .casting import stop_cast, swing_clock, swing_state
from .changing_floor import units as arena_units
from .encounters import (
    INTRO_WAVES, MAX_ENEMIES, REINFORCEMENT_INTERVAL, SURVIVAL_SECONDS, TWIN_DAMAGE, TWIN_HEALTH, Survival,
    danger_clearance, danger_shapes, in_danger, pack_health_budget, sweep_segment, wave_multipliers, wave_plan, wave_roster,
)
from . import dark_classes as dark, tactics
from .charge import Charge, HeroicLeap
from .death_recap import DeathRecap
from .food import collect_roll, conjure_rolls, tick_roll
from .inputs import combat_events, ground_coordinates, input_direction, is_moving, movement_keys
from . import motion
from .legacy import PROFILE_ACTIONS, Legacy, ProfileStore, Run, profiles, rebuild_lobby_stats
from .reconnect import RECONNECT_SECONDS, empty_since, new_ticket, returning_player


DATA_DIR = Path(__file__).parent / "game_data"
MAX_ABILITY_SLOTS = 20
MAX_PARTY_SIZE = 6


def load_json(name: str) -> Any:
    return json.loads((DATA_DIR / name).read_text())


@dataclass
class Player:
    id: str
    name: str
    class_id: str | None = None
    combat_role: str = "damage"
    ready: bool = False
    next_wave_ready: bool = False
    end_match_vote: bool = False
    spectator: bool = False
    disconnected_at: float | None = None
    reconnect_token: str = field(default_factory=secrets.token_urlsafe)
    rejoin_ticket: str | None = None
    was_active: bool = True
    is_bot: bool = False
    bot_role: str = bot_roles.BALANCED
    druid_strategy: str | None = None
    random_class: bool = False
    think_at: float = 0
    x: float = 0
    z: float = 0
    hp: float = 1
    resource: float = 0
    level: int = 1
    xp: int = 0
    dead: bool = False
    target_id: str | None = None
    ally_target_id: str | None = None
    suppress_auto_target: bool = False
    input: dict[str, bool] = field(default_factory=dict)
    direction: tuple[float, float] | None = None
    cooldowns: dict[str, float] = field(default_factory=dict)
    global_cooldown_until: float = 0
    last_cast_error: float = 0
    auto_attack_at: float = 0
    jump_until: float = 0
    jump: motion.Jump | None = None
    look: float | None = None
    on_rock: dict[str, Any] | None = None
    battle: tactics.Battle = field(default_factory=tactics.Battle)
    bond: dark.Bond = field(default_factory=dark.Bond)
    charge: Charge | HeroicLeap | None = None
    stats: dict[str, float] = field(default_factory=dict)
    base_stats: dict[str, float] = field(default_factory=dict)
    abilities: list[str] = field(default_factory=list)
    ability_slots: dict[str, int] = field(default_factory=dict)
    build: list[str] = field(default_factory=list)
    pending_upgrades: list[dict[str, Any]] = field(default_factory=list)
    pending_upgrade_count: int = 0
    stat_ranks: dict[str, int] = field(default_factory=dict)
    casting: dict[str, Any] | None = None
    lobby_upgrades: list[dict[str, Any]] = field(default_factory=list)
    lobby_upgrade_points: int = 0
    facing: float = 0
    shield: float = 0
    shield_until: float = 0
    shield_ability: str | None = None
    hots: list[dict[str, Any]] = field(default_factory=list)
    dots: list[dict[str, Any]] = field(default_factory=list)
    auras: list[dict[str, Any]] = field(default_factory=list)
    auto_attack_haste_until: float = 0
    auto_attack_haste_multiplier: float = 1
    stealth_until: float = 0
    shapeshift_form: str | None = None
    stance_multipliers: dict[str, float] = field(default_factory=dict)
    stance_adds: dict[str, float] = field(default_factory=dict)
    stat_buffs: list[dict[str, Any]] = field(default_factory=list)
    active_effects: list[dict[str, Any]] = field(default_factory=list)
    damage_dealt: float = 0
    wave_damage: float = 0
    healing_done: float = 0
    healing_received: float = 0
    damage_taken: float = 0
    recent_hits: list[tuple[float, float]] = field(default_factory=list)
    death_recap: DeathRecap = field(default_factory=DeathRecap)
    kills: int = 0
    kill_streak: int = 0
    deaths: int = 0
    biggest_hit: float = 0
    mastery_enabled: bool = True
    legacy: Legacy = field(default_factory=Legacy)

    # Class duels use the arena combat rules on the existing wave characters.
    team: str | None = None
    y: float = 0
    mount_health: float = 0
    preparation_rage: float = 0
    surrendered: bool = False
    revives: int = 0
    fear_until: float = 0
    fear_angle: float = 0
    stun_until: float = 0
    slow_until: float = 0
    slow_percent: float = 0
    slow_expirations: dict[float, float] = field(default_factory=dict)
    cover: bots.CoverPlan = field(default_factory=bots.CoverPlan)
    wave_buffs: dict[str, wave_pickups.Buff] = field(default_factory=dict)

    @property
    def mounted(self):
        return False

    @property
    def move_speed(self):
        return self.stats["moveSpeed"] * (5 if wave_pickups.active(self, "haste", time.monotonic()) else 1)


@dataclass
class Enemy:
    id: str
    type: str
    name: str
    x: float
    z: float
    hp: float
    max_health: float
    damage: float
    attack_interval: float
    attack_range: float
    move_speed: float
    armor: float
    xp: int
    target_id: str | None = None
    attack_at: float = 0
    auto_attack_at: float | None = None
    threat: dict[str, float] = field(default_factory=dict)
    boss: bool = False
    elite: bool = False
    phase: int = 1
    patrol_at: float = 0
    waypoint: int = 0
    last_mark: tuple[float, float, float] | None = None
    last_special: str | None = None
    flanked_by: str | None = None
    turn_after: float = 0
    rotation_index: int = 0
    slow_until: float = 0
    slow_percent: float = 0
    slow_expirations: dict[float, float] = field(default_factory=dict)
    fear_until: float = 0
    fear_angle: float = 0
    stun_until: float = 0
    dots: list[dict[str, Any]] = field(default_factory=list)
    active_effects: list[dict[str, Any]] = field(default_factory=list)
    alerted: bool = False
    facing: float = 0
    wander_until: float = 0
    wander_x: float = 0
    wander_z: float = 0
    special_attack_at: float = 0
    casting: dict[str, Any] | None = None
    hit_radius: float = 0.
    model_size: float = 0.
    signature: wave_bosses.Signature | None = None
    linked_to: str | None = None


class Game:
    manual_pulls = False
    mastery_enabled = True
    wave_telegraphs = True
    # A missed ground warning can nearly kill a full-health player.
    # Overlaps within the same dodge window still leave a chance to recover.
    heavy_hit_limit = .90
    heavy_burst_limit = .95

    def __init__(self, store: ProfileStore | None = None) -> None:
        self.constants = load_json("constants.json")
        self.classes = load_json("classes.json")
        for hero in (*combat_stats.SHIELD_CLASSES, *combat_stats.TANK_STANCES):
            self.classes[hero]["tankThreatMultiplier"] = self.constants["tankThreatMultiplier"]
        for hero, factors in self.constants["pveClassDamage"].items():
            self.classes[hero]["damageMultipliers"] = factors
        self.abilities = load_json("abilities.json")
        self.form_skills = tactics.form_skills(self.abilities)
        self.enemies_data = load_json("enemies.json")
        self.enemy_attacks = load_json("enemy_attacks.json")
        self.classes["warrior"]["startingResource"] = self.constants["pveOpeningRage"]
        self._surge_at = math.inf
        self._surge_count = 0
        self.survival: Survival | None = None
        self.wave_event: wave_events.WaveEvent | None = None
        self.waves_data = load_json("waves.json")
        self.bosses = load_json("bosses.json")
        self.upgrades = load_json("upgrades.json")
        self.profiles = store or ProfileStore()
        self._boss_slain = False
        self.players: dict[str, Player] = {}
        self.profiles.rosters.append(self.players)
        self.enemies: dict[str, Enemy] = {}
        self.duel = None
        self.pickups = wave_pickups.Pickups()
        self.first_blood = False
        self._leader_id = None
        self._leader_streak = 0
        self._halfway_hp = None
        self.match_state = "lobby"
        self.wave = {"number": 0, "state": "lobby", "aliveEnemies": 0}
        self.countdown_until: float | None = None
        self.events: list[dict[str, Any]] = []
        self.map_objects: list[dict[str, Any]] = []
        self.ground_effects: list[dict[str, Any]] = []
        self._map_revision = 0
        self._event_seq = 0
        self._ground_effect_seq = 0
        self._player_seq = 0
        self._enemy_seq = 0
        self._last_tick = time.monotonic()
        self._lock = asyncio.Lock()
        self.match_stats: dict[str, dict[str, Any]] = {}
        self.no_active_players_since: float | None = None

    async def reset(self) -> None:
        async with self._lock:
            self._end_duel_locked()
            self.pickups.reset(self)
            self.players.clear()
            self.enemies.clear()
            self.match_state = "lobby"
            self.match_end_at = None
            self.match_stats = {}
            self.no_active_players_since = None
            self.survival = None
            self._end_wave_event_locked()
            self.wave = {"number": 0, "state": "lobby", "aliveEnemies": 0}
            self.countdown_until = None
            self.events.clear()
            self.ground_effects.clear()
            self._map_revision = 0
            self._player_seq = 0
            self._enemy_seq = 0
            self._event_seq = 0
            self._ground_effect_seq = 0

    def _open_seats_locked(self) -> int:
        return max(0, MAX_PARTY_SIZE - sum(not player.spectator and not player.is_bot for player in self.players.values()))

    def add_player_locked(self, reconnect_token: str | None = None, *, bot: bool = False) -> Player:
        if self.no_active_players_since is not None:
            self._check_abandoned_match_locked(time.monotonic())
        if reconnect_token:
            existing = returning_player(self.players.values(), reconnect_token, self.match_state == "running")
            if existing:
                existing.disconnected_at = None
                if self.match_state != "lobby" and existing.was_active and existing.class_id is not None:
                    existing.spectator = False
                    if self.no_active_players_since is not None:
                        self._resume_party_locked(time.monotonic() - self.no_active_players_since)
                    self.no_active_players_since = None
                    if self.duel and existing.id not in self.duel.players:
                        self.duel.join(existing, time.monotonic())
                return existing
        if self.match_state == "lobby" and not bot and not self._open_seats_locked():
            raise ValueError("Lobby is full")
        self._player_seq += 1
        player = Player(id=f"player_{self._player_seq}", name=f"Player {self._player_seq}", is_bot=bot,
                        mastery_enabled=self.mastery_enabled)
        if self.match_state != "lobby":
            player.spectator = True
            player.was_active = False
        self.players[player.id] = player
        if self.match_state == "lobby":
            self._update_countdown_locked()
        return player

    def _resume_party_locked(self, pause: float) -> None:
        if self.survival:
            self.survival.start += pause
        if self.wave_event:
            self.wave_event.start += pause
        if self.wave_event or (self.wave_telegraphs and self.wave.get("boss")):
            self._surge_at += pause
            # Keep the warning on screen for its remaining windup. A player
            # returning mid-eruption still needs the same time to dodge.
            for effect in self.ground_effects:
                if effect.get("telegraph"):
                    effect["impactAt"] += pause
                    effect["expiresAt"] += pause
            for enemy in self.enemies.values():
                enemy.attack_at += pause
                if enemy.auto_attack_at is not None:
                    enemy.auto_attack_at += pause
                enemy.special_attack_at += pause
                if enemy.signature:
                    enemy.signature.resume(pause)
                if enemy.casting:
                    enemy.casting["startAt"] += pause
                    enemy.casting["endAt"] += pause
            for drop in self.pickups.drops:
                drop.spawned += pause
            for p in self.players.values():
                if isinstance(p.jump, wave_bosses.Toss):
                    p.jump.start += pause
                    p.jump_until += pause

    async def add_player(self, reconnect_token: str | None = None) -> Player:
        async with self._lock:
            return self.add_player_locked(reconnect_token)

    async def remove_player(self, player_id: str) -> None:
        async with self._lock:
            player = self.players.get(player_id)
            if player is None:
                return
            if self.match_state == "lobby" or player.spectator:
                if player.name != player.legacy.journal.name or player.legacy.error:
                    self.profiles.save(player)
                self.players.pop(player_id, None)
                if self.match_state == "lobby" and not any(not p.is_bot for p in self.players.values()):
                    self.players.clear()
                if self.match_state == "lobby":
                    self._update_countdown_locked()
            else:
                player.charge = None
                player.input = {}
                player.direction = None
                stop_cast(player, time.monotonic())
                player.next_wave_ready = False
                player.end_match_vote = False
                player.disconnected_at = time.monotonic()
                self.no_active_players_since = empty_since(self.players.values())
                if self.match_state == "running" and end_match.unanimous(self.players):
                    self._restart_to_lobby_locked(keep_connected_spectators=False)

    def _is_present_locked(self, player: Player) -> bool:
        return not player.spectator and player.disconnected_at is None

    def _equip_bot_locked(self, bot: Player, hero: str) -> None:
        combat_stats.equip(bot, hero, bot.bot_role)
        bot.name = f"Bot · {self.classes[hero]['name']}"[:18]
        bot.base_stats = combat_stats.equipped_stats(bot, self.classes[hero])
        stats = bot_roles.lobby_stats(bot)
        bot.lobby_upgrades = [u for u in self.upgrades if u["id"] in stats]
        bot.lobby_upgrade_points = 0
        rebuild_lobby_stats(bot)
        bot.think_at = 0
        bot.ready = True

    async def handle_message(self, player_id: str, msg: dict[str, Any]) -> None:
        async with self._lock:
            player = self.players.get(player_id)
            if not player:
                return
            typ = msg.get("type")
            if typ == "set_name":
                name = str(msg.get("name", "")).strip()
                if name and player.name != name[:18]:
                    player.name = name[:18]
                    self.profiles.save(player)
            elif typ == "save_preferences":
                self.profiles.update_preferences(player, msg.get("preferences"), self.classes)
            elif typ == "add_training_bot" and self.match_state == "lobby" and not player.spectator:
                hero = msg.get("classId")
                role = msg.get("botRole", bot_roles.BALANCED)
                if not bot_roles.allowed(self.classes, hero, role):
                    return
                bot = self.add_player_locked(bot=True)
                bot.bot_role = role
                bot.random_class = hero == "random"
                self._equip_bot_locked(bot, bot_roles.roll(self.classes, role) if bot.random_class else hero)
                self._update_countdown_locked()
            elif typ == "set_bot_role" and self.match_state == "lobby" and self._is_present_locked(player) and not player.is_bot:
                bot_roles.change(self, msg)
            elif typ == "remove_training_bot" and self.match_state == "lobby" and not player.spectator:
                for bot in list(self.players.values()):
                    if bot.is_bot and ("botId" not in msg or msg["botId"] == bot.id):
                        self.players.pop(bot.id)
                self._update_countdown_locked()
            elif typ == "join_party" and self.match_state == "lobby" and player.spectator:
                if player.disconnected_at is not None or not self._open_seats_locked():
                    return
                player.spectator = False
                player.was_active = True
                player.ready = False
                self._update_countdown_locked()
            elif typ in (*PROFILE_ACTIONS, "toggle_talent") and player.disconnected_at is None:
                if typ == "toggle_talent":
                    if self.match_state != "lobby" or not player.mastery_enabled:
                        return
                    if not player.legacy.journal.toggle(msg.get("talent")):
                        return
                    self.profiles.save(player)
                elif not self.profiles.handle(player, msg, self.classes, f"Player {player.id.split('_')[-1]}",
                                              in_lobby=self.match_state == "lobby"):
                    return
                self._profile_changed_locked(player, typ)
                player.ready = False
                self._update_countdown_locked()
            elif typ == "equip_relic" and self.match_state == "running" and self._is_present_locked(player):
                if player.legacy.equip(player, msg.get("offer")):
                    self.profiles.save(player)
            elif typ == "select_role" and self.match_state == "lobby" and self._is_present_locked(player) and not player.is_bot:
                if combat_stats.choose_role(player, msg.get("combatRole")):
                    player.base_stats = combat_stats.equipped_stats(player, self.classes[player.class_id])
                    rebuild_lobby_stats(player)
                    self._update_countdown_locked()
            elif typ == "select_class" and self.match_state == "lobby" and not player.spectator:
                class_id = msg.get("classId")
                if isinstance(class_id, str) and class_id in self.classes:
                    combat_stats.equip(player, class_id, msg.get("combatRole"))
                    player.ready = False
                    data = self.classes[class_id]
                    player.base_stats = combat_stats.equipped_stats(player, data)
                    player.stat_buffs = []
                    player.active_effects = []
                    player.lobby_upgrades = []
                    player.lobby_upgrade_points = 3
                    rebuild_lobby_stats(player)
                    self._update_countdown_locked()
            elif typ == "ready" and self.match_state == "lobby" and not player.spectator:
                player.ready = bool(msg.get("ready")) and self._valid_build_locked(player)
                self._update_countdown_locked()
            elif typ == "next_wave_ready" and self.match_state == "running" and self.wave["state"] == "break" and self._is_present_locked(player):
                player.next_wave_ready = msg.get("ready") is True
            elif typ == "input" and self._is_present_locked(player):
                movement = movement_keys(msg.get("movement"))
                if self._is_ice_blocked_locked(player, time.monotonic()):
                    player.input = {}
                    player.direction = None
                    return
                if is_moving(movement):
                    self._interrupt_movement_locked(player)
                player.input = movement if not player.dead else {}
                player.direction = input_direction(msg.get("direction")) if is_moving(player.input) else None
                if not player.dead and self.match_state == "running":
                    player.look = motion.aim(player, msg, time.monotonic())
            elif typ == "jump" and self.match_state == "running" and not player.dead and self._is_present_locked(player):
                now = time.monotonic()
                if player.charge or player.jump or now < player.jump_until or self._is_ice_blocked_locked(player, now):
                    return
                self._interrupt_movement_locked(player)
                motion.begin(player, now, motion.rock_height(player))
            elif typ == "clear_target" and self.match_state == "running" and self._is_present_locked(player):
                player.target_id = player.ally_target_id = None
                # Stay untargeted through contact and retaliation until the next deliberate selection or attack.
                player.suppress_auto_target = True
            elif typ == "select_target" and self._is_present_locked(player):
                target_id = msg.get("targetId")
                if not isinstance(target_id, str):
                    return
                if target_id in self.enemies and (not self.duel or tactics.visible(player, self.enemies[target_id], time.monotonic())):
                    player.suppress_auto_target = False
                    player.target_id = target_id
                    player.ally_target_id = None
                if target_id in self.players and self._is_present_locked(self.players[target_id]):
                    player.suppress_auto_target = False
                    player.ally_target_id = target_id
                    player.target_id = None
            elif typ == "cycle_target" and self._is_present_locked(player):
                self._cycle_target_locked(player, bool(msg.get("ally")))
                if player.target_id or player.ally_target_id:
                    player.suppress_auto_target = False
            elif typ == "cancel_buff" and self.match_state == "running" and self._is_present_locked(player):
                tactics.cancel_buff(self.duel or self, player, msg.get("abilityId"), time.monotonic(), bool(self.duel))
            elif typ == "cast_ability" and self._is_present_locked(player):
                if not player.dead and self.match_state == "running":
                    motion.aim(player, msg, time.monotonic())
                ground = msg.get("groundPosition")
                slot = msg.get("abilitySlot", 1)
                if type(slot) is int:
                    self._cast_ability_locked(player, slot, ground if isinstance(ground, dict) else None)
            elif typ == "set_ability_slot" and self._is_present_locked(player):
                slot = msg.get("slot")
                if type(slot) is int:
                    self._set_ability_slot_locked(player, msg.get("abilityId"), slot)
            elif typ == "choose_upgrade" and self._is_present_locked(player):
                self._choose_upgrade_locked(player, msg.get("upgradeId"))
            elif typ == "choose_lobby_upgrade" and self.match_state == "lobby" and self._is_present_locked(player):
                self._choose_lobby_upgrade_locked(player, msg.get("upgradeId"))
            elif typ == "remove_lobby_upgrade" and self.match_state == "lobby" and self._is_present_locked(player):
                index = msg.get("index")
                if type(index) is int and 0 <= index < len(player.lobby_upgrades):
                    player.lobby_upgrades.pop(index)
                    player.lobby_upgrade_points += 1
                    rebuild_lobby_stats(player)
                    player.ready = False
                    self._update_countdown_locked()
            elif typ == "reset_lobby_upgrades" and self.match_state == "lobby" and self._is_present_locked(player):
                self._reset_lobby_upgrades_locked(player)
            elif typ in ("vote_end_match", "restart_match") and self.match_state == "running":
                # The old End Game button also counts as a single vote.
                if end_match.vote(self.players, player, True if typ == "restart_match" else msg.get("vote")):
                    self._restart_to_lobby_locked(keep_connected_spectators=False)
            elif typ == "restart_match" and self.match_state in {"defeat", "victory"} and self._is_present_locked(player):
                self._restart_to_lobby_locked()

    def _set_ability_slot_locked(self, player: Player, ability_id: str | None, slot: int) -> None:
        if ability_id and ability_id == self.form_skills.get(player.shapeshift_form):
            ability_id = tactics.form_binding(player)
        if not ability_id or ability_id not in player.abilities:
            return
        if slot < 1 or slot > MAX_ABILITY_SLOTS:
            return
        current_slot = player.ability_slots.get(ability_id, self.abilities[ability_id]["slot"])
        if current_slot == slot:
            return
        other_ability_id = next(
            (
                a
                for a in player.abilities
                if a != ability_id and player.ability_slots.get(a, self.abilities[a]["slot"]) == slot
            ),
            None,
        )
        player.ability_slots[ability_id] = slot
        if other_ability_id:
            player.ability_slots[other_ability_id] = current_slot

    def _restart_to_lobby_locked(self, keep_connected_spectators: bool = True) -> None:
        self._end_duel_locked()
        self.pickups.reset(self)
        self.enemies.clear()
        self.survival = None
        self._end_wave_event_locked()
        self.match_state = "lobby"
        self.wave = {"number": 0, "state": "lobby", "aliveEnemies": 0}
        self.countdown_until = None
        self.no_active_players_since = None
        self.match_stats = {}
        self.events.clear()
        self.ground_effects.clear()
        # A returning party keeps its random slots. Empty lobbies keep no bots.
        has_human = any(not p.is_bot and p.disconnected_at is None for p in self.players.values())
        for pid, player in list(self.players.items()):
            if player.disconnected_at is not None or (player.is_bot and not (has_human and player.random_class)):
                self.players.pop(pid)
        open_seats = self._open_seats_locked()
        for player in self.players.values():
            player.rejoin_ticket = None
            if player.spectator:
                if keep_connected_spectators or not open_seats:
                    continue
                open_seats -= 1
            player.spectator = False
            player.was_active = True
            player.next_wave_ready = False
            player.end_match_vote = False
            if not player.random_class:
                player.class_id = None
            player.ready = False
            player.x = 0
            player.z = 0
            player.hp = 1
            player.resource = 0
            player.level = 1
            player.suppress_auto_target = False
            player.xp = 0
            player.stat_ranks.clear()
            player.dead = False
            player.death_recap.clear()
            player.target_id = None
            player.ally_target_id = None
            player.input = {}
            player.direction = None
            player.cooldowns = {}
            player.ability_slots = {}
            player.global_cooldown_until = 0
            player.auto_attack_at = 0
            player.jump_until = 0
            player.jump = player.look = None
            player.on_rock = None
            player.charge = None
            player.stats = {}
            player.base_stats = {}
            player.abilities = []
            player.build.clear()
            player.pending_upgrades = []
            player.pending_upgrade_count = 0
            player.casting = None
            player.shield = 0
            player.shield_until = 0
            player.hots = []
            player.dots = []
            player.auras = []
            player.auto_attack_haste_until = 0
            player.auto_attack_haste_multiplier = 1
            player.stealth_until = 0
            player.battle = tactics.Battle()
            player.bond = dark.Bond()
            player.shapeshift_form = None
            player.stance_multipliers = {}
            player.stance_adds = {}
            player.stat_buffs = []
            player.active_effects = []
            player.lobby_upgrades = []
            player.lobby_upgrade_points = 0
            player.legacy.run = Run()
            player.damage_dealt = player.wave_damage = 0
            player.healing_done = player.healing_received = 0
            player.damage_taken = 0
            player.kill_streak = player.kills = 0
            player.deaths = 0
            player.biggest_hit = 0
            if player.random_class and player.class_id:
                self._equip_bot_locked(player, player.class_id)

    def _profile_changed_locked(self, player: Player, action: str) -> None:
        rebuild_lobby_stats(player)

    def _valid_build_locked(self, player: Player) -> bool:
        return player.class_id in self.classes and player.lobby_upgrade_points == 0

    def _all_ready_locked(self) -> bool:
        active = [p for p in self.players.values() if self._is_present_locked(p)]
        return any(not p.is_bot for p in active) and all(
            p.ready and self._valid_build_locked(p)
            for p in active
        )

    def _update_countdown_locked(self) -> None:
        if self._all_ready_locked():
            if not self.countdown_until:
                self.countdown_until = time.monotonic() + 3
        else:
            self.countdown_until = None

    def _generate_map_locked(self) -> None:
        self.map_objects = []
        self._map_revision += 1
        # A fixed layout stream keeps cover reproducible even after crits, loot and restarts.
        layout = random.Random(22)
        arena = self.constants["arenaRadius"] - 4.0
        used: list[tuple[float, float, float]] = []
        seq = 0

        def add(type_name: str, x: float, z: float, **extra: Any) -> dict[str, Any]:
            nonlocal seq
            seq += 1
            obj: dict[str, Any] = {"id": f"{type_name}_{seq}", "type": type_name, "x": x, "z": z, "blocksMovement": True, "blocksSight": False, **extra}
            self.map_objects.append(obj)
            return obj

        def overlaps(x: float, z: float, radius: float) -> bool:
            for ux, uz, ur in used:
                if math.hypot(x - ux, z - uz) < radius + ur + 2.0:
                    return True
            return False

        def place_spot(min_r: float, max_r: float, radius: float, attempts: int = 30) -> tuple[float, float] | None:
            for _ in range(attempts):
                angle = layout.random() * math.tau
                dist = layout.uniform(min_r, max_r)
                x = math.cos(angle) * dist
                z = math.sin(angle) * dist
                if not overlaps(x, z, radius):
                    used.append((x, z, radius))
                    return x, z
            return None

        # Leave turning room around each prop and a clear spawn circle at the center.
        for kind, count, low, high, variants in (
            ("tree", layout.randint(27, 36), 0.85, 1.45, 8),
            ("rock", layout.randint(10, 15), 0.55, 1.2, 3),
        ):
            for _ in range(count):
                radius = round(layout.uniform(low, high), 2)
                spot = place_spot(5.5 + radius, arena - radius, radius, attempts=90)
                if spot:
                    variant = layout.randrange(variants)
                    obj = add(kind, *spot, radius=radius, variant=variant, blocksSight=kind == "tree")
                    if kind == "rock":
                        obj["height"] = (0.79, 1.08, 0.61)[variant] * radius

    def _starting_loadout_locked(self, player: Player) -> None:
        rebuild_lobby_stats(player)
        player.abilities = list(self.classes[player.class_id]["startingAbilities"])
        player.ability_slots = {ability_id: slot for slot, ability_id in enumerate(player.abilities, start=1)}

    def _start_match_locked(self) -> None:
        active = [p for p in self.players.values() if self._is_present_locked(p)]
        if any(p.ready for p in active) and not self._all_ready_locked():
            self.countdown_until = None
            return
        if not active:
            self.countdown_until = None
            return
        if any(p.class_id not in self.classes for p in active):
            self.countdown_until = None
            return
        self.first_blood = False
        self.match_state = "running"
        self.pickups.reset(self)
        self._boss_slain = False
        self.countdown_until = None
        self.match_end_at = None
        self._generate_map_locked()
        radius = self.constants["playerSpawnRadius"]
        for index, player in enumerate(active):
            player.rejoin_ticket = None if player.is_bot else new_ticket()
            if player.random_class:
                self._equip_bot_locked(player, bot_roles.roll(self.classes, player.bot_role))
            angle = index * math.tau / max(1, len(active))
            player.x = math.cos(angle) * radius
            player.z = math.sin(angle) * radius
            data = self.classes[player.class_id]
            player.base_stats = combat_stats.equipped_stats(player, data)
            player.legacy.run = Run()
            self._starting_loadout_locked(player)
            self.profiles.save(player)
            player.hp = player.stats["maxHealth"]
            # Extra capacity fills at match start, except rage which opens with one Strike.
            player.resource = data["startingResource"] if data["resourceType"] == "rage" else player.stats["maxResource"]
            player.level = 1
            player.suppress_auto_target = False
            player.xp = 0
            player.stat_ranks.clear()
            player.dead = False
            player.death_recap.clear()
            player.charge = None
            player.shield = 0
            player.shield_until = 0
            player.hots = []
            player.dots = []
            player.auras = []
            player.auto_attack_haste_until = 0
            player.auto_attack_haste_multiplier = 1
            player.stealth_until = 0
            player.battle = tactics.Battle()
            player.bond = dark.Bond()
            player.shapeshift_form = None
            player.stance_multipliers = {}
            player.stance_adds = {}
            player.stat_buffs = []
            player.active_effects = []
            player.auto_attack_at = time.monotonic() + player.stats["autoAttackInterval"]
            player.damage_dealt = player.wave_damage = 0
            player.healing_done = player.healing_received = 0
            player.damage_taken = 0
            player.recent_hits.clear()
            player.kill_streak = player.kills = 0
            player.deaths = 0
            player.biggest_hit = 0
        self.match_stats = {}
        self._start_wave_locked(1)

    def _end_duel_locked(self):
        if self.duel:
            self.duel.finish()
            self.duel = None

    def _award_armor_locked(self, armor: str) -> None:
        for player in self.players.values():
            if (self._is_present_locked(player) and not player.is_bot and player.class_id in self.classes
                    and player.legacy.journal.unlock_armor(player.class_id, armor)):
                self.profiles.save_armor(player)

    def _wave_xp_locked(self, reference_roster: list[str]) -> int:
        """Preserve party and wave XP scaling when a special replaces the regular roster."""
        return sum(self._enemy_stats_locked(kind, i)["xp"] for i, kind in enumerate(reference_roster))

    def _end_wave_event_locked(self) -> None:
        event = self.wave_event
        if not event:
            return
        self.wave_event = None
        if event.blooms:
            self.pickups.drops[:] = [d for d in self.pickups.drops if d.id not in event.blooms]
        if self.map_objects is not event.cover:
            self.map_objects = event.cover
            self._map_revision += 1
        for actor in arena_units(self):
            self._clamp_actor_to_arena_locked(actor)
            self._push_out_of_map_objects_locked(actor)

    def _start_wave_locked(self, number: int) -> None:
        if self.enemies:
            return
        self._end_duel_locked()
        self._end_wave_event_locked()
        now = time.monotonic()
        plan = wave_plan(self.waves_data, number)
        boss_wave = "boss" in plan["composition"]
        active = [p for p in self.players.values() if self._is_present_locked(p)]
        size = max(1, len(active))
        roster = wave_roster(plan, number, size)
        self.survival = None
        self.wave = {
            "number": number, "name": plan["name"], "zone": plan["zone"],
            "state": "active", "boss": boss_wave, "aliveEnemies": 0, "nextWaveAt": None,
        }
        if "special" in plan:
            self.wave["special"] = plan["special"]
        if plan.get("worldEvent"):
            kind = plan["special"]
            xp = self._wave_xp_locked(roster) if kind in ("skyfire", "rift") else 0
            self.wave_event = wave_events.WaveEvent(kind, now, number, self.map_objects, xp)
            floor = self.wave_event.floor
            cover = (floor.growing if floor and floor.props else
                     [obj for obj in self.map_objects if self.wave_event.keep_cover(obj)])
            if cover != self.map_objects:
                self.map_objects = cover
                self._map_revision += 1
            if kind == "rift":
                # Replace six slots, retaining the Bellwing and the canonical
                # pack budget. Hold back the actual actors until their portals open.
                roster.sort(key=lambda t: t != "bellwing")
                reinforcements = wave_events.ELEMENTALS * len(wave_events.RIFT_PAIRS)
                roster[-len(reinforcements):] = reinforcements
        if number == 30 and self.mastery_enabled:
            self._award_armor_locked("waves")
        if boss_wave:
            # Keep the encounter identity stable even after a boss dies before its adds.
            self.wave["bossType"] = roster[0]
            self.wave["hint"] = self.bosses[roster[0]]["hint"]
            if "echoBoss" in plan and plan.get("special") != "twinBoss":
                self.wave["echoBoss"] = plan["echoBoss"]
        if "hint" in plan:
            self.wave["hint"] = plan["hint"]
        hazard = {"tide": "tide", "caldera": "lava", "storm": "tempest", "eruption": "eruption",
                  "abyss": "maelstrom", "fault": "fault", "jungle": "vines"}.get(plan["zone"])
        if self.wave_event:
            # The rifts and dragon are complete patterns. Do not layer random
            # strikes on top of them. Vents keep their normal warning time.
            hazard = {"volcano": "eruption", "flood": "tide"}.get(self.wave_event.kind)
        self.wave["hazard"] = "arena_" + hazard if number >= 5 and hazard else None
        self._surge_at = now + (9 if boss_wave else 7) if self.wave["hazard"] else math.inf
        self._surge_count = 0
        for player in self.players.values():
            player.wave_damage = 0
            player.next_wave_ready = False
        for player in active:
            if player.dead:
                player.dead = False
                player.death_recap.clear()
                player.hp = player.stats.get("maxHealth", 100) * 0.6
                self._clear_player_dots_locked(player)
            if player.class_id == "warrior":
                player.resource = max(player.resource, self.constants["pveOpeningRage"])
            self._push_out_of_map_objects_locked(player)
        if self.wave.get("special") == "skyfire":
            self.pickups.begin(self)
            self._halfway_hp = None
            return
        if plan.get("special") in ("mirror", "challengers") and active:
            from .wave_duel import WaveDuel
            self.duel = WaveDuel(self, active, self._wave_xp_locked(roster), now)
            self.pickups.begin(self)
            self._halfway_hp = sum(e.hp for e in self.enemies.values()) / 2
            return
        for index, typ in enumerate(roster):
            enemy = self.spawn_enemy_locked(typ, slot=index)
            if boss_wave and typ == "bellwing":
                boss = next(iter(self.enemies.values()))
                enemy.x, enemy.z = boss.x * .91, boss.z * .91
                self._push_out_of_map_objects_locked(enemy)
            # Stagger the march across the courtyard, never the detection of players.
            # These waypoints are fixed at spawn and independent of where the party moves.
            enemy.patrol_at = now if enemy.boss else now + 0.55 + 1.65 * (index // (2 + size))
            enemy.wander_x, enemy.wander_z = -enemy.x * .65, -enemy.z * .65
            enemy.wander_until = enemy.patrol_at + 20
        if "referenceComposition" in plan:
            reference = wave_roster({**plan, "composition": plan["referenceComposition"]}, number, size)
            xp, remainder = divmod(self._wave_xp_locked(reference), len(roster))
            for index, enemy in enumerate(self.enemies.values()):
                enemy.xp = xp + int(index < remainder)
                if plan["special"] == "twinBoss":
                    enemy.hp = enemy.max_health = round(enemy.max_health * TWIN_HEALTH, 1)
                    enemy.damage *= TWIN_DAMAGE
                elif number == 3:
                    # The first horde doubles the opening pack before health budgets start.
                    enemy.hp = enemy.max_health = round(enemy.max_health * .5, 1)
        scale = 1.0
        if not boss_wave and number >= 6:
            # Keep the relative durability of each role and its elite modifier.
            effective_hp = sum(e.max_health * (1 + e.armor / 100) for e in self.enemies.values())
            scale = pack_health_budget(number, size, self.constants["pveHealthPerAlly"]["regular"]) / effective_hp
            for enemy in self.enemies.values():
                enemy.hp = enemy.max_health = round(enemy.max_health * scale, 1)

        if not boss_wave and number % 10 == 4:
            # Keep the chapter's opening pack intact. The timed groups add at
            # most half a pack of XP in total and never stack extra healers.
            pool = [kind for kind in roster if kind not in {"oracle", "bellwing"}]
            batch_size = min(5, 2 + size // 2)
            batches = (SURVIVAL_SECONDS - 1) // REINFORCEMENT_INTERVAL
            xp = sum(e.xp for e in self.enemies.values()) // (2 * batches * batch_size)
            health, damage = (.5, .6) if number == 4 else (.6, .75)
            self.survival = Survival(now, pool, batch_size, health_scale=scale * health,
                                     damage_scale=damage, xp=xp, slot=len(roster))

        if number == 1:
            self._leader_id, self._leader_streak = None, 0
        self.pickups.begin(self)
        self._halfway_hp = sum(e.hp for e in self.enemies.values()) / 2
        if self.wave_event and self.wave_event.kind == "rift":
            event = self.wave_event
            xp, remainder = divmod(event.xp, len(roster))
            for index, enemy in enumerate(list(self.enemies.values())):
                enemy.xp = xp + int(index < remainder)
                if enemy.type in wave_events.ELEMENTALS:
                    event.reserves.append(self.enemies.pop(enemy.id))
            self.wave["aliveEnemies"] = len(self.enemies)

    def _tick_survival_locked(self, now: float) -> None:
        siege = self.survival
        if not siege:
            return
        if not siege.remaining(now):
            if not self.enemies:
                self._clear_wave_locked(now)
            return
        # Skip missed groups after a slow frame. Never bank enemies at the cap.
        batch = int((now - siege.start) // REINFORCEMENT_INTERVAL)
        if batch <= siege.batch:
            return
        siege.batch = batch
        for _ in range(min(siege.batch_size, MAX_ENEMIES - len(self.enemies))):
            enemy = self.spawn_enemy_locked(siege.pool[siege.slot % len(siege.pool)], slot=siege.slot)
            siege.slot += 1
            enemy.hp = enemy.max_health = round(enemy.max_health * siege.health_scale, 1)
            enemy.damage *= siege.damage_scale
            enemy.xp = siege.xp
            enemy.wander_x, enemy.wander_z = -enemy.x * .65, -enemy.z * .65
            enemy.wander_until = now + 20

    def _check_wave_leader_locked(self):
        # Sample once, including waves consisting of one boss.
        reserve = sum(e.hp for e in self.wave_event.reserves) if self.wave_event else 0
        if self._halfway_hp is None or reserve + sum(e.hp for e in self.enemies.values()) > self._halfway_hp:
            return
        self._halfway_hp = None
        party = sorted((p for p in self.players.values() if self._is_present_locked(p)),
                       key=lambda p: p.wave_damage, reverse=True)
        if not party or not party[0].wave_damage or (len(party) > 1 and party[0].wave_damage == party[1].wave_damage):
            self._leader_id, self._leader_streak = None, 0
            return
        leader = party[0]
        self._leader_streak = self._leader_streak + 1 if leader.id == self._leader_id else 1
        self._leader_id = leader.id
        if 2 <= self._leader_streak <= 6:
            self._emit_locked(dict(type="damage_leader", sourceId=leader.id, killerClass=leader.class_id,
                                   streak=self._leader_streak))

    def _spawn_position_locked(self, slot: int) -> tuple[float, float]:
        radius = self.constants["enemySpawnRadius"]
        active = [p for p in self.players.values() if self._is_present_locked(p)]
        best, best_score = (radius, 0), -math.inf
        # Wave and roster index determine the spawn. Use fixed alternate points
        # if a party is kiting on the rim, outside aggro range wherever possible.
        start = math.radians((self.wave["number"] * 53 + slot * 137.5) % 360)
        for offset in range(64):
            angle = start + offset * 25 * math.tau / 64
            x, z = math.cos(angle) * radius, math.sin(angle) * radius
            clearance = min(
                min((math.hypot(x - p.x, z - p.z) - self.constants["enemyVision"]["range"] - 1
                     for p in active), default=8),
                min((math.hypot(x - e.x, z - e.z) - 2 for e in self.enemies.values()), default=2),
                min((math.hypot(x - o["x"], z - o["z"]) - o.get("radius", 1) - 0.75
                     for o in self.map_objects if o.get("blocksMovement")), default=2),
            )
            if clearance >= 0:
                return x, z
            if clearance > best_score:
                best, best_score = (x, z), clearance
        return best

    def _encounter_multipliers(self, number: int, allies: int) -> tuple[float, float]:
        return wave_multipliers(number)

    def spawn_enemy_locked(self, typ: str, position: dict[str, float] | None = None, *, slot: int | None = None) -> Enemy:
        self._enemy_seq += 1
        if slot is None:
            slot = len(self.enemies)
        if typ == "boss":
            typ = "arena_overlord"
        if position:
            x, z = position.get("x", 0), position.get("z", 0)
        else:
            x, z = self._spawn_position_locked(slot)
        enemy = Enemy(id=f"enemy_{self._enemy_seq}", type=typ, x=x, z=z,
                      waypoint=slot + max(1, self.wave.get("rank", self.wave["number"])),
                      facing=math.atan2(-x, -z), **self._enemy_stats_locked(typ, slot))
        enemy.special_attack_at = time.monotonic() + (3.0 if enemy.boss else 2.0)
        if enemy.boss and self.wave_telegraphs and self.wave.get("boss"):
            enemy.signature = wave_bosses.Signature(self.bosses[typ].get("signature"), enemy.special_attack_at)
        self._push_out_of_map_objects_locked(enemy)
        self._clamp_actor_to_arena_locked(enemy)
        self._choose_wander_target_locked(enemy)
        self.enemies[enemy.id] = enemy
        self.wave["aliveEnemies"] = len(self.enemies)
        return enemy

    def _enemy_stats_locked(self, typ, slot):
        boss = typ in self.bosses
        data = self.bosses[typ] if boss else self.enemies_data[typ]
        # A non-linear raid can encounter the same room at different ranks.
        number = max(1, self.wave.get("rank", self.wave["number"]))
        allies = max(0, sum(self._is_present_locked(p) for p in self.players.values()) - 1)
        late = max(0, number - 7)
        health_multiplier, damage_multiplier = self._encounter_multipliers(number, allies)
        health_multiplier *= 1 + allies * self.constants["pveHealthPerAlly"]["boss" if boss else "regular"]
        elite = not boss and number >= 8 and (slot + 1) % 5 == 0
        if elite:
            health_multiplier *= 1.3
            damage_multiplier *= self.constants["pveEliteDamageMultiplier"]
        speed_multiplier = 1 + min(0.22, max(0, number - 6) * 0.012)
        # On repeat rotations the first boss must not revert to its tutorial stats.
        base_hp, base_damage = data["maxHealth"], data["damage"]
        if boss and number > INTRO_WAVES:
            base_hp = max(b["maxHealth"] for b in self.bosses.values())
            base_damage = max(b["damage"] for b in self.bosses.values())
        # Enemy counts saturate at 20. Extra bots beyond a full party should
        # still increase enemy health, without diluting the shared XP to zero.
        xp_divisor = 1 if boss else 1 + min(allies, MAX_PARTY_SIZE - 1) * .22
        hp = round(base_hp * health_multiplier, 1)
        return dict(
            name=("Empowered " if elite else "") + data["name"],
            hp=hp, max_health=hp, damage=base_damage * damage_multiplier,
            attack_interval=data["attackInterval"] * (1 - min(0.18, late * 0.008)),
            attack_range=data["attackRange"], move_speed=data["moveSpeed"] * speed_multiplier,
            armor=data["armor"], boss=boss, elite=elite,
            xp=round(data["xp"] * (1 + (number - 1) * 0.05) / xp_divisor),
        )

    async def tick(self) -> None:
        async with self._lock:
            now = time.monotonic()
            dt = min(0.1, now - self._last_tick)
            self._last_tick = now
            if self.match_state == "lobby" and self.countdown_until and now >= self.countdown_until:
                if self._all_ready_locked():
                    self._start_match_locked()
                else:
                    self.countdown_until = None
            if self._check_abandoned_match_locked(now):
                return
            self._check_end_states_locked()
            if self.match_state != "running":
                return
            self._tick_survival_locked(now)
            if self.wave_event and self.wave_event.floor:
                event = self.wave_event
                elapsed = now - event.start
                event.floor.advance(self, elapsed, *event.surface(elapsed))
                if event.reserves:
                    event.release_pairs(self, now)
            self.pickups.tick(self, now)
            self._tick_players_locked(now, dt)
            self._tick_enemies_locked(now, dt)
            self._tick_ground_effects_locked(now)
            self._tick_arena_surge_locked(now)
            if self.wave_event:
                self.wave_event.tick(self, now)
            self._check_end_states_locked()
            if self.match_state != "running":
                return
            if self.wave["state"] == "break":
                votes, required = self._break_votes_locked()
                if now >= self.wave["nextWaveAt"] or votes == required > 0:
                    self._start_wave_locked(self.wave["number"] + 1)

    def _break_votes_locked(self) -> tuple[int, int]:
        participants = [p for p in self.players.values() if self._is_present_locked(p) and not p.is_bot]
        return sum(p.next_wave_ready for p in participants), len(participants)

    def _control_movement_locked(self, player: Player, now: float, dt: float) -> bool:
        """Return True when an encounter controls movement and actions this tick."""
        if self.wave_telegraphs and self.wave.get("boss"):
            return wave_bosses.control(self, player, now, dt)
        return False

    def _tick_players_locked(self, now: float, dt: float) -> None:
        if self.duel:
            return self.duel.tick_team(self.players, now, dt)
        for player in self.players.values():
            if not self._is_present_locked(player) or player.dead:
                continue
            if player.is_bot and not isinstance(player.jump, wave_bosses.Toss):
                bots.drive(self, player, now, False)
            self._tick_stat_buffs_locked(player, now)
            self._tick_hots_locked(player, now)
            self._tick_player_dots_locked(player, now)
            if player.dead:
                continue
            self._tick_player_auras_locked(player, now)
            tactics.tick_summons(self, player, now, dt, False)
            if player.bond.pet:
                dark.tick_demon(self, player, now, False, dt)
            if player.shield_until and now >= player.shield_until:
                player.shield = 0
                player.shield_until = 0
            regen = player.stats.get("resourceRegen", 0) * dt
            if self.wave["state"] == "break":
                regen *= 2
            player.resource = min(player.stats.get("maxResource", 100), player.resource + regen)
            if self._control_movement_locked(player, now, dt):
                continue
            if isinstance(player.charge, HeroicLeap):
                if player.charge.advance(player, dt):
                    player.charge.land(self, player, False)
                continue
            if player.charge:
                self._advance_charge_locked(player, dt)
                continue
            dx, dz = motion.heading(player, now)
            if self._is_ice_blocked_locked(player, now):
                dx = 0
                dz = 0
                player.input = {}
                player.direction = None
            speed = player.stats.get("moveSpeed", 5)
            if wave_pickups.active(player, "haste", now):
                speed *= 5
            for effect in player.active_effects:
                if "speedFactor" in effect and now < effect["endAt"]:
                    speed *= effect["speedFactor"]
            if tactics.moving_away(self, player, dx, dz, now, False):
                speed *= 1.10
            previous_floor = motion.rock_height(player)
            if (self.wave_event and self.wave_event.kind == "glacier"
                    and self.wave_event.touches(player, now - self.wave_event.start)):
                speed *= 1.65
            player.x += dx * speed * dt
            player.z += dz * speed * dt
            self._push_out_of_map_objects_locked(player, jumping=now < player.jump_until)
            if player.jump or previous_floor:
                floor = motion.rock_height(player)
                drop = motion.land(player, now, floor) if player.jump else previous_floor - floor
                if (drop > self.constants["fallDamage"]["safeHeight"] and not self._is_ice_blocked_locked(player, now)
                        and not wave_pickups.active(player, "aegis", now)):
                    damage = motion.fall_damage(player, drop, self.constants["fallDamage"],
                                                self._effective_armor(player, now))
                    player.hp -= damage
                    self._record_player_hit_locked(player, damage, "arena", "fall_damage", "physical", now, combat=False)
                    if player.dead:
                        continue
            self._clamp_actor_to_arena_locked(player)
            # Only assist on contact with a hostile or a sentry who can see us.
            # Walking past an unaware enemy from behind must never pull it.
            if (player.shapeshift_form not in tactics.CASTER_SPELLS
                    and not player.suppress_auto_target and not player.target_id and not player.ally_target_id and not self._is_stealthed_locked(player, now)
                    and player.stats.get("autoAttackRange", 2) <= 2.4):
                reachable = (e for e in self.enemies.values()
                             if self._target_distance(player, e) <= player.stats.get("autoAttackRange", 2)
                             and not (e.signature and e.signature.blocked(self, player, "auto_attack"))
                             and (not self._line_of_sight_blocked_locked(player.x, player.z, e.x, e.z)
                                  if e.alerted else self._enemy_can_see_locked(e, player, now)))
                nearest = min(reachable, key=lambda e: self._target_distance(player, e), default=None)
                if nearest:
                    player.target_id = nearest.id
            if (now >= player.auto_attack_at and player.target_id in self.enemies
                    and not player.casting):
                enemy = self.enemies[player.target_id]
                auto_range = player.stats.get("autoAttackRange", 2.0)
                if (not tactics.no_auto(player, enemy, now) and self._target_distance(player, enemy) <= auto_range
                        and not (enemy.signature and enemy.signature.blocked(self, player, "auto_attack"))
                        and not self._line_of_sight_blocked_locked(player.x, player.z, enemy.x, enemy.z)):
                    self._break_stealth_locked(player)
                    dx = enemy.x - player.x
                    dz = enemy.z - player.z
                    if player.look is None:
                        player.facing = math.atan2(dx, dz)
                    raw, school = tactics.auto_attack(self, player, pvp=False)
                    self._emit_locked({"type": "auto_attack", "sourceId": player.id, "targetId": enemy.id})
                    before = enemy.hp
                    self._damage_enemy_locked(player, enemy, raw, school, 1, "auto_attack")
                    dark.on_swing(player, enemy, before - enemy.hp, now)
                    interval = player.stats["autoAttackInterval"] / (player.auto_attack_haste_multiplier if now < player.auto_attack_haste_until else 1)
                    player.auto_attack_at = now + interval
            if player.casting and "pulses" in player.casting:
                tactics.tick_channel(self, player, now, False)
                continue
            if player.casting:
                self._tick_channel_cast_locked(player, now)
            if player.casting and now >= player.casting["endAt"]:
                casting = player.casting
                stop_cast(player, now)
                target = self.enemies.get(casting.get("targetId") or "") if casting else None
                if target:
                    dx = target.x - player.x
                    dz = target.z - player.z
                    player.facing = math.atan2(dx, dz)
                self._finish_cast_locked(player, casting["abilityId"], casting.get("targetId"), started_cast=True)

    def _interrupt_enemy_locked(self, enemy: Enemy, reason: str = "stunned") -> None:
        if enemy.casting:
            self._emit_locked({"type": "cast_cancelled", "sourceId": enemy.id,
                               "abilityId": enemy.casting["abilityId"], "status": reason})
            enemy.casting = None
        # A trap can land after the wind-up ends but before its pending hits resolve.
        self._remove_warnings_locked(enemy.id)

    def _stun_enemy_locked(self, source: Player, enemy: Enemy, ability_id: str, duration: float, now: float) -> bool:
        if duration <= 0 or enemy.id not in self.enemies:
            return False
        # A resisted stun must leave both the cast and its pending ground hits intact.
        if enemy.boss:
            self._emit_locked({"type": "status", "sourceId": source.id, "targetId": enemy.id,
                               "abilityId": ability_id, "status": "stun_immune"})
            return False
        enemy.stun_until = max(enemy.stun_until, now + duration)
        self._interrupt_enemy_locked(enemy)
        self._upsert_active_effect_locked(enemy, source.id, ability_id, "debuff", duration, now)
        enemy.active_effects[-1]["stun"] = True
        self._emit_locked({"type": "status", "sourceId": source.id, "targetId": enemy.id,
                           "abilityId": ability_id, "status": "stunned", "duration": duration})
        return True

    def _tick_enemies_locked(self, now: float, dt: float) -> None:
        if self.duel:
            return self.duel.tick_team(self.enemies, now, dt)
        # A travelling wave only threatens the part of its lane still ahead.
        hazards = tuple(sweep_segment(e, e["_front"], 1.) if "_front" in e else e
                        for e in self.ground_effects if e.get("telegraph") and e["sourceId"] == "arena")
        for enemy in list(self.enemies.values()):
            if enemy.slow_until and now >= enemy.slow_until:
                tactics.refresh_slow(enemy, now)
            self._tick_dots_locked(enemy, now)
            if enemy.id not in self.enemies:
                continue
            if now < enemy.stun_until:
                tactics.tick_control(self, enemy, now, dt, False)
                if not tactics.protected(enemy, now) and not any(tactics.active(enemy, key, now) for key in tactics.ROOTS):
                    dark.flee(self, enemy, now, dt, False)
                if enemy.casting:
                    self._interrupt_enemy_locked(enemy)
                continue
            if enemy.boss and enemy.phase == 1 and enemy.hp <= enemy.max_health * 0.5:
                enemy.phase = 2
                enemy.special_attack_at = min(enemy.special_attack_at, now + 1.5)
                self._emit_locked({"type": "status", "sourceId": enemy.id, "targetId": enemy.id,
                                   "abilityId": "boss_enrage", "status": "enraged"})
            if enemy.signature:
                enemy.signature.advance(self, enemy, now)
            if enemy.casting:
                if now >= enemy.casting["endAt"]:
                    if self.enemy_attacks[enemy.casting["abilityId"]]["shape"] == "heal":
                        self._finish_mend_locked(enemy)
                    enemy.casting = None
                continue
            if enemy.signature and enemy.signature.diving(self, enemy, now):
                continue
            frozen = tactics.frozen(enemy, now)
            if not frozen and any(in_danger(zone, enemy.x, enemy.z) for zone in hazards):
                # Keep tracking aggro, but leave the warning before winding up a new attack.
                target = self._enemy_target_locked(enemy, now)
                enemy.target_id = target.id if target else None
                goal = target or enemy
                self._advance_enemy_locked(enemy, goal.x, goal.z, now, dt, hazards=hazards)
                continue
            # Healers can respond to a wounded ally before spotting a player.
            if enemy.type in ("bellwing", "oracle"):
                self._tick_enemy_special_locked(enemy, now, hazards)
                if enemy.casting:
                    continue
                escort = min((e for e in self.enemies.values() if e != enemy and (e.boss or e.alerted or e.hp < e.max_health)),
                             key=lambda e: e.hp / e.max_health, default=None)
                if not frozen and escort and (self._distance(enemy, escort) > 7 or self._line_of_sight_blocked_locked(
                        enemy.x, enemy.z, escort.x, escort.z)):
                    self._advance_enemy_locked(enemy, escort.x, escort.z, now, dt, hazards=hazards)
                    continue
            target = self._enemy_target_locked(enemy, now)
            if not target:
                self._wander_enemy_locked(enemy, now, dt, hazards)
                continue
            enemy.target_id = target.id
            # A flanked foe needs a moment to turn towards the rogue. Existing
            # warnings still resolve on time and other party members stay fair targets.
            if target.id == enemy.flanked_by and now < enemy.turn_after:
                continue
            if enemy.boss:
                if enemy.signature:
                    enemy.signature.offer(self, enemy, target, now)
                self._tick_boss_special_locked(enemy, now)
            else:
                self._tick_enemy_special_locked(enemy, now, hazards)
            if enemy.casting:
                continue
            dist = self._distance(enemy, target)
            if dist > enemy.attack_range or self._line_of_sight_blocked_locked(enemy.x, enemy.z, target.x, target.z):
                # Wave bosses can fire while pursuing. Share the swing clock with
                # close attacks so stepping across the range boundary never doubles up.
                if enemy.boss and dist > enemy.attack_range and (school := self.bosses[enemy.type].get("rangedSchool")):
                    if enemy.auto_attack_at is None:
                        enemy.auto_attack_at = now + enemy.attack_interval * .5
                    if (now >= enemy.auto_attack_at and dist <= self.constants["waveBossRangedAuto"]["range"]
                            and not self._line_of_sight_blocked_locked(enemy.x, enemy.z, target.x, target.z)):
                        self._enemy_auto_attack_locked(enemy, target, now, ranged_school=school)
                self._pursue_locked(enemy, target, now, dt, hazards)
            elif now >= enemy.attack_at:
                data = self.bosses[enemy.type] if enemy.boss else self.enemies_data[enemy.type]
                self._start_enemy_cast_locked(enemy, target, data.get("basic", "enemy_swing"), now)
                if enemy.casting:
                    enemy.attack_at = max(enemy.attack_at, now + enemy.attack_interval)
            elif enemy.auto_attack_at is not None and now >= enemy.auto_attack_at:
                # Direct hits fill the recovery between warnings. A cast, stun, flank
                # or a blocked line of sight always takes priority over a swing.
                self._enemy_auto_attack_locked(enemy, target, now)

    def _enemy_auto_attack_locked(self, enemy: Enemy, target: Player, now: float, *, ranged_school: str | None = None) -> None:
        if tactics.protected(target, now) or self._is_ice_blocked_locked(target, now):
            return
        data = self.bosses[enemy.type] if enemy.boss else self.enemies_data[enemy.type]
        basic = data.get("basic", "enemy_swing")
        if ranged_school:
            kind, school = "bolt", ranged_school
            multiplier = self.constants["waveBossRangedAuto"]["damage"]
        else:
            kind = "arrow" if basic == "enemy_volley" else "bolt" if enemy.attack_range >= 5 else "melee"
            school = self.enemy_attacks[basic]["school"] if kind == "bolt" else "physical"
            multiplier = self.constants["pveEnemyAutoDamage"]
        disarmed = tactics.active(enemy, tactics.DISARM, now)
        if (disarmed and not enemy.boss) or (kind == "bolt" and tactics.silenced(enemy, now)):
            return
        enemy.auto_attack_at = now + enemy.attack_interval
        raw = enemy.damage * multiplier
        if disarmed:
            raw *= .7
        image = None if enemy.boss else self._mirror_target_locked(enemy, target, now)
        victim, scale = (image, 1) if image else tactics.intercept(self, target, now)
        enemy.facing = math.atan2(victim.x - enemy.x, victim.z - enemy.z)
        self._emit_locked(dict(type="auto_attack", sourceId=enemy.id, targetId=victim.id, kind=kind, school=school))
        if image:
            tactics.hit_pet(self, enemy.id, image, raw, "auto_attack")
            return
        if not enemy.boss and kind == "bolt":
            counter = tactics.counter(self, enemy, victim, now, False)
            if counter == "reflected":
                self._damage_enemy_locked(victim, enemy, raw * .75, school, 1, tactics.REFLECT)
            if counter:
                return
        effect = dict(sourceId=enemy.id, abilityId="auto_attack", damage=raw, school=school, kind=kind)
        damage = self._warning_damage_locked(victim, effect, enemy, scale, now)
        self._record_player_hit_locked(victim, damage, enemy.id, "auto_attack", school, now)

    def _mirror_target_locked(self, enemy: Enemy, target: Player, now: float):
        return next((pet for pet in target.battle.summons if pet.kind == "image" and pet.hp > 0
                     and now < pet.end and tactics.can_see(self, enemy, pet, False)), None)

    def _pursue_locked(self, enemy: Enemy, target: Player, now: float, dt: float, hazards: tuple[dict, ...] = ()) -> None:
        self._advance_enemy_locked(enemy, target.x, target.z, now, dt, hazards=hazards)

    def _approach_direction(self, actor: Player | Enemy, x: float, z: float) -> tuple[float, float]:
        if self.wave_event and self.wave_event.floor and self.wave_event.floor.paths:
            floor = self.wave_event.floor
            if floor.strength >= 1 and (direction := floor.paths.direction(actor, x, z)):
                return direction
        distance = math.hypot(x - actor.x, z - actor.z) or 1
        dx, dz = (x - actor.x) / distance, (z - actor.z) / distance
        # Steer tangentially past trees instead of pushing forever against their trunks.
        for obj in self.map_objects:
            if not obj.get("blocksMovement") or "radius" not in obj:
                continue
            ox, oz = obj["x"] - actor.x, obj["z"] - actor.z
            clearance = self._prop_clearance(actor, obj)
            if ox * ox + oz * oz > (clearance + 0.42) ** 2:
                continue
            ahead, side = dx * ox + dz * oz, dx * oz - dz * ox
            if 0 < ahead < distance and abs(side) < clearance:
                scale = (1 if side >= 0 else -1) / max(0.01, math.hypot(ox, oz))
                dx, dz = oz * scale, -ox * scale
                break
        return dx, dz

    def _evade_arena_locked(self, enemy: Enemy, dx: float, dz: float, step: float,
                            hazards: tuple[dict, ...]) -> tuple[float, float]:
        # Inside a warning, maximize clearance from the worst overlapping shape.
        # Outside, skirt the edge towards the target or wait if the lane is cut off.
        clearance = min(danger_clearance(zone, enemy.x, enemy.z) for zone in hazards)
        escaping = clearance <= 0
        # Look far enough ahead to pick an exit beyond the edge instead of
        # steering into a tree and oscillating in front of its trunk.
        probe = max(step, .35 - clearance) if escaping else step
        obstacles = [dict(o, radius=self._prop_clearance(enemy, o) - 1e-6)
                     for o in self.map_objects if o.get("blocksMovement") and "radius" in o
                     and math.hypot(enemy.x - o["x"], enemy.z - o["z"]) < probe + o["radius"] + .55]
        best = -math.inf if escaping else .01
        direction = (0., 0.)
        for ux, uz in bots.DIRECTIONS:
            x, z = enemy.x + ux * probe, enemy.z + uz * probe
            if not self._inside_arena_locked(x, z, 1) or any(
                self._segment_intersects_object(enemy.x, enemy.z, x, z, o) for o in obstacles
            ):
                continue
            clearance = min(danger_clearance(zone, x, z) for zone in hazards)
            if not escaping and clearance <= 0:
                continue
            forward = dx * ux + dz * uz
            score = clearance + .01 * probe * forward if escaping else forward
            if score > best:
                best, direction = score, (ux, uz)
        return direction

    def _advance_enemy_locked(self, enemy: Enemy, x: float, z: float, now: float, dt: float,
                              patrol: bool = False, hazards: tuple[dict, ...] = ()) -> None:
        if tactics.frozen(enemy, now):
            return
        dx, dz = self._approach_direction(enemy, x, z)
        step = enemy.move_speed * (1 - enemy.slow_percent if now < enemy.slow_until else 1) * dt
        if patrol and not enemy.boss:
            step *= .9
        if any(in_danger(zone, enemy.x + dx * step, enemy.z + dz * step) for zone in hazards):
            dx, dz = self._evade_arena_locked(enemy, dx, dz, step, hazards)
            if not dx and not dz:
                return
        heading = math.atan2(dx, dz)
        if patrol:
            # Patrols turn gradually, so detection follows their facing.
            turn = math.remainder(heading - enemy.facing, math.tau)
            limit = math.radians(155) * dt
            if abs(turn) > limit:
                enemy.facing = math.remainder(enemy.facing + math.copysign(limit, turn), math.tau)
                return
        enemy.facing = heading
        enemy.x += dx * step
        enemy.z += dz * step
        self._push_out_of_map_objects_locked(enemy)
        self._clamp_actor_to_arena_locked(enemy)

    def _boss_pattern_active_locked(self, except_boss: Enemy | None = None) -> bool:
        # Reserve the safe zones until the end of both parts of a linked pattern.
        if any(e.get("abilityId") in ("boss_geyser", "boss_time_lock") for e in self.ground_effects):
            return True
        return any(boss.boss and boss is not except_boss and (
            (boss.casting and boss.casting["abilityId"].startswith("boss_"))
            or boss.last_special in {"boss_abyss", "boss_clock"}
            or (boss.signature and boss.signature.takeoff is not None)
        ) for boss in self.enemies.values())

    def _tick_boss_special_locked(self, enemy: Enemy, now: float) -> None:
        if enemy.casting or now < enemy.special_attack_at:
            return
        if any(e.get("sourceId") == "arena" for e in self.ground_effects):
            return
        if self._boss_pattern_active_locked(except_boss=enemy):
            return
        target = self._enemy_target_locked(enemy, now)
        if not target or self._line_of_sight_blocked_locked(enemy.x, enemy.z, target.x, target.z):
            return
        boss = self.bosses[enemy.type]
        rotation = list(boss["rotation"])
        if self.wave["number"] > INTRO_WAVES and "veteran" in boss:
            rotation.append(boss["veteran"])
        if enemy.phase == 2 and "phaseTwo" in boss:
            rotation.append(boss["phaseTwo"])
        if "echoBoss" in self.wave:
            guest = self.bosses[self.wave["echoBoss"]]["rotation"]
            # Borrow the opening pattern, including both parts of the clock.
            rotation.extend(guest[:2] if guest[0] == "boss_clock" else guest[:1])
        # Entering phase two must never skip the second half of a linked pair.
        index = rotation.index(enemy.last_special) + 1 if enemy.last_special in rotation else 0
        ability = rotation[index % len(rotation)]
        if self.enemy_attacks[ability].get("type") == "enemy_charge" and tactics.frozen(enemy, now):
            return
        self._start_enemy_cast_locked(enemy, target, ability, now)
        if not enemy.casting:
            return
        enemy.last_special = ability
        enemy.rotation_index += 1
        enemy.special_attack_at = now + self.enemy_attacks[ability]["cooldown"] * (0.74 if enemy.phase == 2 else 1)

    def _tick_enemy_special_locked(self, enemy: Enemy, now: float, hazards: tuple[dict, ...] = ()) -> None:
        if enemy.casting or now < enemy.special_attack_at:
            return
        data = self.enemies_data[enemy.type]
        ability = data.get("special")
        if not ability or self.wave["number"] < data.get("unlock", 1):
            return
        attack = self.enemy_attacks[ability]
        if attack["shape"] == "heal":
            injured = [e for e in self.enemies.values() if e != enemy and 0 < e.hp < e.max_health
                       and self._distance(enemy, e) <= attack["range"]
                       and not self._line_of_sight_blocked_locked(enemy.x, enemy.z, e.x, e.z)]
            target = min(injured, key=lambda e: e.hp / e.max_health, default=None)
        elif ability == "enemy_reap":
            living = [p for p in self.players.values() if self._is_present_locked(p) and not p.dead
                      and not self._is_stealthed_locked(p, now) and self._distance(enemy, p) <= attack["range"]
                      and (p.id == enemy.target_id or enemy.threat.get(p.id, 0) > 0
                           or self._enemy_can_see_locked(enemy, p, now))]
            target = max(living, key=lambda p: self._distance(enemy, p), default=None)
        else:
            target = self._enemy_target_locked(enemy, now)
        if not target or not attack.get("minRange", 0) <= self._distance(enemy, target) <= attack["range"]:
            return
        if attack.get("type") == "enemy_charge" and (
                tactics.frozen(enemy, now) or any(in_danger(zone, target.x, target.z) for zone in hazards)):
            return
        if self._line_of_sight_blocked_locked(enemy.x, enemy.z, target.x, target.z):
            return
        self._start_enemy_cast_locked(enemy, target, ability, now)
        if not enemy.casting:
            return
        enemy.rotation_index += 1
        pace = 1 if attack["shape"] == "heal" else max(0.72, 1 - max(0, self.wave["number"] - 10) * 0.015)
        enemy.special_attack_at = now + attack["cooldown"] * pace

    def _start_enemy_cast_locked(self, enemy: Enemy, target: Player | Enemy, ability_id: str, now: float,
                                 *, shapes: list[dict] | None = None) -> None:
        if now < enemy.stun_until or tactics.silenced(enemy, now):
            return
        attack = self.enemy_attacks[ability_id]
        if attack.get("school") == "physical" and not enemy.boss and tactics.active(enemy, tactics.DISARM, now):
            enemy.attack_at = now + .15
            return
        duration = attack["windup"]
        enemy.facing = math.atan2(target.x - enemy.x, target.z - enemy.z)
        enemy.casting = {"abilityId": ability_id, "targetId": target.id, "startAt": now,
                         "endAt": now + duration, "duration": duration}
        if "hint" in attack:
            enemy.casting.update(name=attack["name"], hint=attack["hint"])
        enemy.attack_at = max(enemy.attack_at, now + duration + 0.6)
        # Keep the first auto separate from the telegraphed impact and respect
        # raid opening timers. Do not bank missed attacks during a long cast.
        enemy.auto_attack_at = max(enemy.auto_attack_at or 0, now + duration + .25)
        self._emit_locked({"type": "cast", "sourceId": enemy.id, "targetId": target.id,
                           "abilityId": ability_id, "castTime": duration})
        if isinstance(target, Enemy):
            return
        if (target.shapeshift_form not in tactics.CASTER_SPELLS
                and not target.suppress_auto_target and target.target_id is None and target.ally_target_id is None
                and self._target_distance(target, enemy) <= target.stats.get("autoAttackRange", 2)):
            target.target_id = enemy.id
        # Alternate axes after each pair of boss attacks. Overlapping shapes share one hit.
        rotation = (enemy.rotation_index // 2 + enemy.phase - 1) * math.pi / 4
        tx, tz = target.x, target.z
        if not enemy.boss and ability_id in ("enemy_swing", "enemy_bolt", "enemy_volley", "enemy_pierce"):
            image = self._mirror_target_locked(enemy, target, now)
            if image:
                tx, tz = image.x, image.z
                enemy.casting["targetId"] = image.id
        if attack.get("echoPosition") and enemy.last_mark:
            tx, tz, previous_angle = enemy.last_mark
            rotation = previous_angle + math.pi / 4
        if shapes is None:
            # Keep the original mark through basic attacks and scripted follow-ups.
            if not enemy.boss or ability_id.startswith("boss_"):
                enemy.last_mark = (target.x, target.z, rotation)
            shapes = danger_shapes(attack, enemy.x, enemy.z, tx, tz, rotation)
        if ability_id == "boss_cleave":
            # Changing threat during the windup cannot transfer the reduced hit.
            shapes[0]["_braced"] = target.id
        if ability_id in {"boss_triple_meteor", "boss_breaths"}:
            # Each mark locks once. Unseen players do not attract secondary attacks.
            others = [p for p in self.players.values() if p != target and self._is_present_locked(p)
                      and not p.dead and not self._is_stealthed_locked(p, now)
                      and not self._line_of_sight_blocked_locked(enemy.x, enemy.z, p.x, p.z)
                      and (enemy.threat.get(p.id, 0) > 0 or self._enemy_can_see_locked(enemy, p, now))]
            others.sort(key=lambda p: self._distance(enemy, p), reverse=True)
            for i, player in enumerate(others[:2], start=1):
                if ability_id == "boss_triple_meteor":
                    shapes[i] = {"x": player.x, "z": player.z}
                else:
                    # Preserve the middle beam on the main target and aim the side heads.
                    angle = math.atan2(player.z - enemy.z, player.x - enemy.x)
                    shapes[(i - 1) * 2].update(x=enemy.x + 55 * math.cos(angle), z=enemy.z + 55 * math.sin(angle))
        self._warn_locked(enemy.id, ability_id, shapes, enemy.damage, now)

    def _finish_mend_locked(self, caster: Enemy) -> None:
        key = caster.casting["abilityId"]
        attack = self.enemy_attacks[key]
        target = self.enemies.get(caster.casting["targetId"])
        if not target or tactics.protected(target, time.monotonic()) or self._distance(caster, target) > attack["range"]:
            return
        if self._line_of_sight_blocked_locked(caster.x, caster.z, target.x, target.z):
            return
        amount = attack["amount"] if "amount" in attack else attack["fraction"] * target.max_health
        healed = min(target.max_health - target.hp, amount)
        if healed <= 0:
            return
        target.hp += healed
        self._emit_locked({"type": "heal", "sourceId": caster.id, "targetId": target.id,
                           "abilityId": key, "amount": round(healed, 1), "school": attack.get("school", "shadow")})

    def _tick_arena_surge_locked(self, now: float) -> None:
        if now < self._surge_at or self.wave["state"] != "active" or not self.wave.get("hazard"):
            return
        if self._boss_pattern_active_locked():
            return
        active = [p for p in self.players.values() if self._is_present_locked(p) and not p.dead]
        if not active:
            return
        target = active[self._surge_count % len(active)]
        radius = self.constants["arenaRadius"]
        # Geometry may rotate between casts. The arena's element never does.
        ability = self.wave["hazard"]
        angle = (self._surge_count * 2.4) % math.tau
        if ability in ("arena_eruption", "arena_tempest"):
            # Offset vents leave room between the circles even on the first waves.
            shapes = [{"x": target.x, "z": target.z}]
            count = 3 if ability == "arena_tempest" else 2
            for i in range(count):
                a = angle + math.tau * i / count
                x, z = target.x + 8.5 * math.cos(a), target.z + 8.5 * math.sin(a)
                if math.hypot(x, z) < radius:
                    shapes.append({"x": x, "z": z})
        elif ability == "arena_maelstrom":
            # The chosen player starts within the ring and can run into its calm eye.
            scale = min(1., 5 / max(.001, math.hypot(target.x, target.z)))
            if scale == 1.:
                shapes = [{"x": target.x + 5 * math.cos(angle), "z": target.z + 5 * math.sin(angle)}]
            else:
                shapes = [{"x": target.x * (1 - scale), "z": target.z * (1 - scale)}]
        elif ability == "arena_fault":
            shapes = []
            for a in (angle, angle + math.pi / 2):
                dx, dz = math.cos(a) * radius * 2, math.sin(a) * radius * 2
                shapes.append({"fromX": target.x - dx, "fromZ": target.z - dz,
                               "x": target.x + dx, "z": target.z + dz})
        else:
            axis = "x" if self._surge_count % 2 else "z"
            origin = getattr(target, axis)
            lane = ({"fromX": origin, "fromZ": -radius, "x": origin, "z": radius} if axis == "x"
                    else {"fromX": -radius, "fromZ": origin, "x": radius, "z": origin})
            shapes = [lane]
            if len(active) >= 3 and self.wave["number"] >= 5:
                second = max((getattr(p, axis) for p in active), key=lambda v: abs(v - origin))
                if abs(second - origin) >= 8:
                    shapes.append({**lane, axis: second, "from" + axis.upper(): second})
        damage = self.constants["pveArenaDamageMultiplier"] * (14 + min(24, self.wave["number"]) * 1.5)
        self._warn_locked("arena", ability, shapes, damage, now)
        self._surge_count += 1
        self._surge_at = now + max(9, 15 - self.wave["number"] * 0.35)

    def _warn_locked(self, source_id: str, ability_id: str, shapes: list[dict], damage: float, now: float) -> None:
        attack = self.enemy_attacks[ability_id]
        impact = now + attack["windup"]
        group = self._ground_effect_seq + 1
        base_damage = damage * attack.get("power", 1)
        party_damage = base_damage * self.constants["waveTelegraphDamage"] if self.wave_telegraphs else base_damage
        if self.wave_telegraphs and source_id == "arena":
            party_damage *= self.constants["waveArenaPartyDamage"]
        # All parts of one cast share a hit list, including across moving wave ticks.
        hit_ids: set[str] = set()
        for shape in shapes:
            self._ground_effect_seq += 1
            self.ground_effects.append({
                "id": f"warning_{self._ground_effect_seq}", "type": attack.get("type", "enemy_strike"),
                "telegraph": True, "group": group, "sourceId": source_id, "abilityId": ability_id, "_hit": hit_ids,
                "radius": attack["radius"], "innerRadius": attack.get("innerRadius", 0), **shape,
                "school": attack["school"], "damage": party_damage,
                "duration": attack["windup"], "impactAt": impact, "expiresAt": impact,
            })
            if source_id == "arena":
                # Luring a boss into a surge should not speed up the kill.
                self.ground_effects[-1]["_enemyDamage"] = base_damage
            if attack.get("travel"):
                self.ground_effects[-1].update(travel=attack["travel"], expiresAt=impact + attack["travel"])

    def _remove_warnings_locked(self, source_id: str) -> None:
        self.ground_effects[:] = [effect for effect in self.ground_effects
                                  if not effect.get("telegraph") or effect["sourceId"] != source_id]

    def _resolve_warnings_locked(self, now: float) -> None:
        arena_hits: list[tuple[Enemy, dict]] = []
        follow_ups = {}
        for effect in list(self.ground_effects):
            if not effect.get("telegraph") or now < effect["impactAt"]:
                continue
            travel = effect.get("travel", 0)
            if effect not in self.ground_effects:
                continue
            if now >= effect["expiresAt"]:
                self.ground_effects.remove(effect)
            source_id, ability = effect["sourceId"], effect["abilityId"]
            source = self.enemies.get(source_id)
            if source_id != "arena" and (not source or now < source.stun_until):
                continue
            if source and effect["type"] == "enemy_charge":
                # The charge may have been telegraphed before the root landed.
                if tactics.frozen(source, now):
                    continue
                source.x, source.z = effect["x"], effect["z"]
                self._push_out_of_map_objects_locked(source)
                self._clamp_actor_to_arena_locked(source)
            geometry = {key: effect[key] for key in ("x", "z", "radius", "innerRadius", "fromX", "fromZ", "cone")
                        if key in effect}
            if "_front" not in effect:
                self._emit_locked({"type": "ground_impact", "sourceId": source_id, "abilityId": ability,
                                   "school": effect["school"], **geometry})
            if travel:
                # Sweep between authoritative ticks. A runner cannot be hit twice
                # by following the crest or slip through a skipped server frame.
                start = effect.get("_front", 0.)
                end = min(1., (now - effect["impactAt"]) / travel)
                geometry = sweep_segment(effect, start, end)
                effect["_front"] = end
            hits = effect["_hit"]
            if ability in ("boss_geyser", "boss_time_lock") and source and source.signature:
                follow_ups[source_id] = (ability, hits)
            if source_id == "arena":
                for enemy in self.enemies.values():
                    if enemy.id not in hits and in_danger(geometry, enemy.x, enemy.z) and not tactics.protected(enemy, now):
                        hits.add(enemy.id)
                        arena_hits.append((enemy, effect))
            for player in self.players.values():
                if not self._is_present_locked(player) or player.dead:
                    continue
                for pet in player.battle.summons:
                    # An intercepted bolt consumes the totem once, before damage.
                    # Its warning circle may visually overlap the totem at impact.
                    if pet.kind == "grounding" and ability in {"enemy_bolt", "enemy_withering_curse"}:
                        continue
                    if pet.hp > 0 and pet.kind != "circle" and pet.id not in hits and in_danger(geometry, pet.x, pet.z):
                        hits.add(pet.id)
                        tactics.hit_pet(self, source_id, pet, effect["damage"], ability)
                if self._is_ice_blocked_locked(player, now):
                    continue
                if player.id in hits or not in_danger(geometry, player.x, player.z):
                    continue
                hits.add(player.id)
                if ability == "boss_geyser":
                    continue  # The jet launches heroes. Only landing causes damage.
                scale = .35 if effect.get("_braced") == player.id else 1
                if source and not source.boss and ability in {"enemy_swing", "enemy_bolt", "enemy_withering_curse"}:
                    if effect["school"] != "physical":
                        counter = tactics.counter(self, source, player, now, False)
                        if counter == "reflected":
                            self._damage_enemy_locked(player, source, effect["damage"] * .75,
                                                      effect["school"], 1, tactics.REFLECT)
                            if source.hp <= 0:
                                break
                        if counter:
                            continue
                    player, scale = tactics.intercept(self, player, now)
                if ability == "enemy_withering_curse":
                    self._apply_curse_locked(player, dict(effect, damage=effect["damage"] * scale), now)
                    continue
                if source and effect["school"] == "physical" and tactics.active(source, tactics.DISARM, now):
                    scale *= .7 if source.boss else 0
                damage = self._warning_damage_locked(player, effect, source, scale, now)
                self._record_player_hit_locked(player, damage, source_id, ability, effect["school"], now)

        # Resolve all simultaneous shapes before the last kill can clear the wave.
        # Environmental damage awards shared XP without player threat, crits or kill credit.
        for enemy, effect in arena_hits:
            if enemy.id not in self.enemies:
                continue
            self._arena_hit_locked(enemy, effect["_enemyDamage"], effect["school"], effect["abilityId"], now)
        for source_id, (ability, hits) in follow_ups.items():
            if boss := self.enemies.get(source_id):
                boss.signature.follow_up(self, boss, ability, hits, now)

    def _arena_hit_locked(self, enemy: Enemy, raw: float, school: str, ability: str, now: float) -> None:
        if enemy.signature and (enemy.signature.links or enemy.signature.takeoff is not None):
            return
        damage = self._mitigate(raw, enemy.armor)
        tactics.release(enemy, tactics.BREAKABLE, now)
        enemy.hp = max(0, enemy.hp - damage)
        self._emit_locked({"type": "damage", "sourceId": "arena", "targetId": enemy.id,
                           "amount": round(damage, 1), "school": school, "abilityId": ability})
        if enemy.hp <= 0:
            self._kill_enemy_locked(enemy.id)

    def _record_player_hit_locked(self, player: Player, damage: float, source_id: str, ability_id: str,
                                  school: str, now: float | None = None, *, combat: bool = True,
                                  source_name: str | None = None) -> None:
        """Record a resolved hit after HP and absorption have been applied."""
        if now is None:
            now = time.monotonic()
        player.death_recap.record(self, damage, source_id, ability_id, school, now,
                                  lethal=player.hp <= 0, source_name=source_name)
        player.damage_taken += damage
        if combat and player.class_id == "warrior":
            player.resource = min(player.stats["maxResource"], player.resource + damage * 0.35)
        if player.hp <= 0:
            if not player.dead:
                player.kill_streak = 0
                player.deaths += 1
            player.dead = True
            player.jump, player.jump_until = None, 0
            player.charge = None
            player.input = {}
            player.direction = None
            player.casting = None
            self._clear_player_dots_locked(player)
        elif combat and damage > 0 and player.casting and "pulses" not in player.casting:
            player.casting["endAt"] += 0.18
        self._emit_locked({"type": "damage", "sourceId": source_id, "targetId": player.id,
                           "amount": round(damage, 1), "school": school, "abilityId": ability_id})

    def _warning_damage_locked(self, player: Player, effect: dict, source: Enemy | None,
                               scale: float, now: float) -> float:
        ability = effect["abilityId"]
        raw = effect["damage"] * scale
        melee = ability in {"enemy_swing", "enemy_pierce"} or effect.get("kind") == "melee"
        heavy = (self.wave_telegraphs and effect.get("telegraph", False)
                 or effect["sourceId"] == "arena" or ability.startswith("boss_"))
        return self._incoming_hit_locked(player, raw, now, heavy=heavy, melee=source if melee else None)

    def _apply_curse_locked(self, target: Player, effect: dict, now: float) -> None:
        ability, source = effect["abilityId"], effect["sourceId"]
        target.dots = [dot for dot in target.dots if dot["abilityId"] != ability]
        target.dots.append({"sourceId": source, "sourceName": getattr(self.enemies.get(source), "name", None),
                            "abilityId": ability, "amount": effect["damage"],
                            "school": "shadow", "nextTick": now + 1.5, "endAt": now + 6, "tickInterval": 1.5})
        self._upsert_active_effect_locked(target, source, ability, "debuff", 6, now)
        self._emit_locked({"type": "status", "sourceId": source, "targetId": target.id,
                           "abilityId": ability, "status": "cursed", "duration": 6})

    def _tick_player_dots_locked(self, player: Player, now: float) -> None:
        for dot in list(player.dots):
            if dot["abilityId"] == tactics.PACT:
                tactics.debt_tick(self, player, dot, now, False)
                if player.dead:
                    return
                continue
            if now >= dot["endAt"]:
                player.dots.remove(dot)
                continue
            if now < dot["nextTick"]:
                continue
            damage = self._incoming_hit_locked(player, dot["amount"], now, heavy=dot.get("heavy", False))
            self._record_player_hit_locked(player, damage, dot["sourceId"], dot["abilityId"], dot["school"], now,
                                           combat=False, source_name=dot.get("sourceName"))
            dot["nextTick"] = now + dot["tickInterval"]
            if player.dead:
                return

    @staticmethod
    def _clear_player_dots_locked(player: Player) -> None:
        ability_ids = {dot.get("abilityId") for dot in player.dots if player.dead or dot["abilityId"] != tactics.PACT}
        player.dots = [dot for dot in player.dots if dot["abilityId"] not in ability_ids]
        if player.dead:
            player.battle.summons.clear()
        player.active_effects = [effect for effect in player.active_effects if effect.get("abilityId") not in ability_ids]

    def _enemy_target_locked(self, enemy: Enemy, now: float) -> Player | None:
        if now < enemy.stun_until:
            return None
        living = [p for p in self.players.values() if not p.dead and self._is_present_locked(p) and not self._is_stealthed_locked(p, now)]
        if enemy.alerted and living:
            best = max(living, key=lambda p: enemy.threat.get(p.id, 0))
            if enemy.threat.get(best.id, 0) > 0:
                return best
            if any(p.id == enemy.target_id for p in living):
                return self.players[enemy.target_id]
        # A death, disconnect or Vanish cannot transfer aggro to an unseen ally.
        seen = (p for p in living if self._enemy_can_see_locked(enemy, p, now))
        target = min(seen, key=lambda p: self._distance(enemy, p), default=None)
        if enemy.alerted:
            enemy.threat.clear()
        enemy.alerted = target is not None
        enemy.target_id = target.id if target else None
        if target:
            self._emit_locked({"type": "enemy_alert", "sourceId": enemy.id, "targetId": target.id})
        return target

    def _enemy_can_see_locked(self, enemy: Enemy, player: Player, now: float | None = None) -> bool:
        dx = player.x - enemy.x
        dz = player.z - enemy.z
        distance = math.hypot(dx, dz)
        if self._is_stealthed_locked(player, time.monotonic() if now is None else now):
            return False
        vision = self.constants["enemyVision"]
        if distance > vision["range"]:
            return False
        angle = math.remainder(math.atan2(dx, dz) - enemy.facing, math.tau)
        if distance and abs(angle) > math.radians(vision["halfAngle"]):
            return False
        return not self._line_of_sight_blocked_locked(enemy.x, enemy.z, player.x, player.z)

    def _wander_enemy_locked(self, enemy: Enemy, now: float, dt: float, hazards: tuple[dict, ...] = ()) -> None:
        if now < enemy.patrol_at:
            return
        if now >= enemy.wander_until or math.hypot(enemy.wander_x - enemy.x, enemy.wander_z - enemy.z) < 1.4:
            self._choose_wander_target_locked(enemy)
            enemy.wander_until = now + 5.0 + enemy.waypoint % 5
        if self.wave_event and self.wave_event.kind == "flood":
            # Move submerged patrol goals onto the beach. Otherwise a
            # sentry can spend its entire patrol staring out to sea.
            floor = self.wave_event.floor
            depth = enemy.wander_x * floor.dx + enemy.wander_z * floor.dz
            if depth < floor.value + 1:
                delta = floor.value + 2 - depth
                enemy.wander_x += floor.dx * delta
                enemy.wander_z += floor.dz * delta
        self._advance_enemy_locked(enemy, enemy.wander_x, enemy.wander_z, now, dt, patrol=True, hazards=hazards)

    def _choose_wander_target_locked(self, enemy: Enemy) -> None:
        enemy.waypoint += 1
        radius = 4 + ((enemy.waypoint * 7) % (self.constants["arenaRadius"] - 8))
        angle = math.radians((enemy.waypoint * 137.5) % 360)
        enemy.wander_x = math.cos(angle) * radius
        enemy.wander_z = math.sin(angle) * radius

    @staticmethod
    def _prop_clearance(entity: Any, obj: dict) -> float:
        edge = obj["radius"] + .55
        # A melee attacker must be able to reach a player atop even the largest rock.
        if isinstance(entity, Enemy) and obj.get("type") == "rock":
            return min(edge, entity.attack_range - .05)
        return edge

    def _push_out_of_map_objects_locked(self, entity: Any, *, jumping: bool = False) -> None:
        # A jump grants passage only across the rock entered. Keep supporting
        # the player after landing until their whole footprint clears its rim.
        player = entity if isinstance(entity, Player) else None
        previous = player.on_rock if player else None
        for _ in range(3):
            moved = False
            if player:
                player.on_rock = None
            for obj in self.map_objects:
                if not obj.get("blocksMovement"):
                    continue
                if "width" in obj and "depth" in obj:
                    half_w = obj["width"] / 2 + 0.55
                    half_d = obj["depth"] / 2 + 0.55
                    dx = entity.x - obj["x"]
                    dz = entity.z - obj["z"]
                    if abs(dx) < half_w and abs(dz) < half_d:
                        push_x = half_w - abs(dx)
                        push_z = half_d - abs(dz)
                        if push_x < push_z:
                            entity.x = obj["x"] + (half_w if dx >= 0 else -half_w)
                        else:
                            entity.z = obj["z"] + (half_d if dz >= 0 else -half_d)
                        moved = True
                    continue
                dx = entity.x - obj["x"]
                dz = entity.z - obj["z"]
                dist = math.hypot(dx, dz)
                min_dist = self._prop_clearance(entity, obj)
                if dist < min_dist:
                    if player and obj.get("type") == "rock" and (jumping or previous is obj):
                        player.on_rock = obj
                        continue
                    entity.x = obj["x"] + (dx / dist if dist else 1) * min_dist
                    entity.z = obj["z"] + (dz / dist if dist else 0) * min_dist
                    moved = True
            if not moved:
                break

    def _line_of_sight_blocked_locked(self, x1: float, z1: float, x2: float, z2: float) -> bool:
        return any(obj.get("blocksSight") and self._segment_intersects_object(x1, z1, x2, z2, obj) for obj in self.map_objects)

    @staticmethod
    def _segment_intersects_object(x1: float, z1: float, x2: float, z2: float, obj: dict[str, Any]) -> bool:
        if "width" in obj and "depth" in obj:
            min_x = obj["x"] - obj["width"] / 2
            max_x = obj["x"] + obj["width"] / 2
            min_z = obj["z"] - obj["depth"] / 2
            max_z = obj["z"] + obj["depth"] / 2
            dx = x2 - x1
            dz = z2 - z1
            t_min = 0.0
            t_max = 1.0
            for start, delta, low, high in ((x1, dx, min_x, max_x), (z1, dz, min_z, max_z)):
                if abs(delta) < 0.0001:
                    if start < low or start > high:
                        return False
                else:
                    t1 = (low - start) / delta
                    t2 = (high - start) / delta
                    t_min = max(t_min, min(t1, t2))
                    t_max = min(t_max, max(t1, t2))
                    if t_min > t_max:
                        return False
            return True
        cx = obj["x"]
        cz = obj["z"]
        radius = obj.get("radius", 0.8)
        dx = x2 - x1
        dz = z2 - z1
        length_sq = dx * dx + dz * dz
        if length_sq <= 0:
            return math.hypot(cx - x1, cz - z1) <= radius
        t = max(0, min(1, ((cx - x1) * dx + (cz - z1) * dz) / length_sq))
        closest_x = x1 + dx * t
        closest_z = z1 + dz * t
        return math.hypot(cx - closest_x, cz - closest_z) <= radius

    def _interrupt_movement_locked(self, player: Player) -> None:
        if not player.casting:
            return
        self._cancel_cast_gcd_locked(player)
        self._emit_locked({"type": "cast_cancelled", "sourceId": player.id, "abilityId": player.casting["abilityId"]})
        stop_cast(player, time.monotonic())

    def _reject_cast_locked(self, player: Player, ability_id: str, reason: str) -> None:
        now = time.monotonic()
        if now - player.last_cast_error < 0.15:
            return
        player.last_cast_error = now
        self._emit_locked({"type": "cast_rejected", "sourceId": player.id,
                           "abilityId": ability_id, "status": reason})

    def _cast_ability_locked(self, player: Player, slot: int, ground_position: dict[str, Any] | None = None) -> None:
        if self.duel:
            self.duel._cast_locked(player, slot, ground_position)
            return self.duel.resolve_deaths()
        now = time.monotonic()
        known, slots = tactics.action_bar(player, self.form_skills)
        ability_id = next((a for a in known if slots.get(a, self.abilities[a]["slot"]) == slot), None)
        if not ability_id or player.dead or isinstance(player.jump, wave_bosses.Toss):
            return
        if ability_id == tactics.ICE_BLOCK and self._is_ice_blocked_locked(player, now):
            return tactics.cancel_ice_block(self, player, now, pvp=False)
        if player.casting or player.charge:
            return self._reject_cast_locked(player, ability_id, "casting")
        ability = tactics.selected_spell(player, self.abilities[ability_id])
        if now < player.global_cooldown_until or now < player.cooldowns.get(ability_id, 0):
            return self._reject_cast_locked(player, ability_id, "cooldown")
        if not self._ability_form_allowed_locked(player, ability):
            return self._reject_cast_locked(player, ability_id, "form")
        cost = self._ability_cost_locked(player, ability)
        if player.resource < cost:
            return self._reject_cast_locked(player, ability_id, "resource")
        if ability.get("castTime", 0) > 0 and (is_moving(player.input) or now < player.jump_until):
            return self._reject_cast_locked(player, ability_id, "moving")
        if ability["targetType"] == "hybrid":
            return tactics.dash(self, player, ability, ground_position, now, False, cost)
        if ability_id == tactics.CIRCLE:
            return tactics.circle(self, player, now, False)
        if ability["targetType"] == "ground":
            self._cast_ground_ability_locked(player, ability_id, ground_position)
            return
        if ability["targetType"] == "enemy":
            target = self.enemies.get(player.target_id or "")
            # Resolve the target and the cast in the same tick. Never redirect a
            # deliberate shot at a living target, even when it is out of range.
            if not target or target.hp <= 0:
                target = min(
                    (enemy for enemy in self.enemies.values()
                     if enemy.hp > 0 and self._target_distance(player, enemy) <= ability["range"]
                     and not (enemy.signature and enemy.signature.blocked(self, player, ability_id))
                     and not self._line_of_sight_blocked_locked(player.x, player.z, enemy.x, enemy.z)),
                    key=lambda enemy: self._target_distance(player, enemy), default=None,
                )
                if target:
                    player.suppress_auto_target = False
                    player.target_id, player.ally_target_id = target.id, None
        else:
            target = player if ability["targetType"] == "self" else self.players.get(player.ally_target_id or player.id)
        # Friendly spells that require an ally target fall back to self if no valid ally is selected.
        if ability["targetType"] == "ally":
            if ability_id in tactics.REQUIRE_LIVING_ALLY and not tactics.living_ally(player, target, now, False):
                return self._reject_cast_locked(player, ability_id, "target")
            if target and not self._is_present_locked(target):
                return
            target = target or player
        if ability_id == "paladin_lay_on_hands" and (not target or target is not player and (getattr(target, "dead", False) or self._distance(player, target) > ability.get("range", 0) or self._line_of_sight_blocked_locked(player.x, player.z, target.x, target.z))):
            target = player
        if not target or (ability["targetType"] == "ally" and target.dead
                          and ability_id in {tactics.FREEDOM, tactics.KINGS, "paladin_blessing_of_might"}):
            return self._reject_cast_locked(player, ability_id, "target")
        if isinstance(target, Enemy) and target.signature and target.signature.reject_cast(self, player, ability_id):
            return
        if self._target_distance(player, target) > ability.get("range", 0):
            return self._reject_cast_locked(player, ability_id, "range")
        if target is not player and self._line_of_sight_blocked_locked(player.x, player.z, target.x, target.z):
            return self._reject_cast_locked(player, ability_id, "sight")
        cast_time = ability.get("castTime", 0)
        if cast_time > 0:
            dx = target.x - player.x
            dz = target.z - player.z
            player.facing = math.atan2(dx, dz)
            effective_cast_time = cast_time if ability_id in tactics.CHANNELS else cast_time / max(0.1, player.stats.get("castSpeed", 1.0))
            cdr = player.stats.get("cooldownReduction", 0.0)
            gcd_duration = self.constants["globalCooldown"] * (1 - cdr) if ability.get("globalCooldown") else 0
            gcd_until = now + gcd_duration
            if gcd_duration:
                player.global_cooldown_until = gcd_until
            player.casting = {"abilityId": ability_id, "targetId": getattr(target, "id", None), "startAt": now,
                              "endAt": now + effective_cast_time, "duration": effective_cast_time,
                              "gcdUntil": gcd_until}
            if ability_id == "warlock_siphon_life" or ability_id in tactics.CHANNELS:
                dark.begin_siphon(player, ability, now, cost)
            for effect in ability.get("effects", []):
                if effect.get("type") == "channel_damage":
                    player.casting["channelNextTick"] = now
                    player.casting["channelTickInterval"] = effect.get("tickInterval", 0.5)
                    break
            self._emit_locked({"type": "cast", "sourceId": player.id, "targetId": getattr(target, "id", None), "abilityId": ability_id, "castTime": effective_cast_time})
            return
        self._finish_cast_locked(player, ability_id, getattr(target, "id", None))

    def _cancel_cast_gcd_locked(self, player: Player) -> None:
        if not player.casting:
            return
        gcd_until = player.casting.get("gcdUntil", 0)
        if gcd_until and player.global_cooldown_until == gcd_until:
            player.global_cooldown_until = 0

    def _finish_cast_locked(self, player: Player, ability_id: str, target_id: str | None, started_cast: bool = False) -> None:
        now = time.monotonic()
        ability = self.abilities[ability_id]
        if ability["targetType"] == "unit":
            ability = tactics.unit_spell(ability, friendly=not target_id or target_id in self.players)
        cost = self._ability_cost_locked(player, ability)
        if player.dead or player.resource < cost or (not started_cast and now < player.global_cooldown_until) or now < player.cooldowns.get(ability_id, 0) or not self._ability_form_allowed_locked(player, ability):
            return
        target = player if ability["targetType"] == "self" else self.enemies.get(target_id or "") if ability["targetType"] == "enemy" else self.players.get(target_id or player.id)
        if ability["targetType"] == "ally":
            if ability_id in tactics.REQUIRE_LIVING_ALLY and not tactics.living_ally(player, target, now, False):
                return self._reject_cast_locked(player, ability_id, "target")
            if target and not self._is_present_locked(target):
                return
            target = target or player
        if ability_id == "paladin_lay_on_hands" and (not target or target is not player and (getattr(target, "dead", False) or self._distance(player, target) > ability.get("range", 0) or self._line_of_sight_blocked_locked(player.x, player.z, target.x, target.z))):
            target = player
        if not target or (ability["targetType"] == "ally" and target.dead
                          and ability_id in {tactics.FREEDOM, tactics.KINGS, "paladin_blessing_of_might"}):
            return self._reject_cast_locked(player, ability_id, "target")
        if isinstance(target, Enemy) and target.signature and target.signature.reject_cast(self, player, ability_id):
            return
        if self._target_distance(player, target) > ability.get("range", 0):
            return self._reject_cast_locked(player, ability_id, "range")
        if target is not player and self._line_of_sight_blocked_locked(player.x, player.z, target.x, target.z):
            return self._reject_cast_locked(player, ability_id, "sight")
        if not tactics.execute_allowed(ability, target):
            return self._reject_cast_locked(player, ability_id, "execute")
        player.resource -= cost
        if self._ability_breaks_stealth_locked(ability):
            self._break_stealth_locked(player)
        cdr = player.stats.get("cooldownReduction", 0.0)
        player.cooldowns[ability_id] = now + ability["cooldown"] * (1 - cdr)
        if ability.get("globalCooldown") and not started_cast:
            player.global_cooldown_until = now + self.constants["globalCooldown"] * (1 - cdr)
        if ability_id != "warrior_charge":
            event = {"type": "cast_complete", "sourceId": player.id, "targetId": getattr(target, "id", None), "abilityId": ability_id}
            if self.abilities[ability_id]["targetType"] == "unit":
                event["kind"] = ability["effects"][0]["type"]
            if any(e["type"] == "cone_damage" for e in ability["effects"]):
                event["facing"] = player.facing
            self._emit_locked(event)
        if ability["effects"][0]["type"] in ("tactical", "silence"):
            return tactics.apply(self, player, target, ability, now, False)
        if ability_id == "paladin_blessing_of_might":
            stats = {e["stat"]: e["multiplier"] for e in ability["effects"]}
            return tactics.apply_stats(self, player, target, ability_id, stats, ability["effects"][0]["duration"], now, False)
        for effect in ability["effects"]:
            scaling = effect.get("scaling", {})
            stat = scaling.get("stat")
            value = self._effective_armor(player, now) if stat == "armor" else player.stats.get(stat, 0)
            amount = effect.get("amount", 0) + value * scaling.get("coefficient", 0)
            amount = tactics.form_amount(self, player, effect, amount)
            enemy_targets = self._effect_enemy_targets_locked(player, target, effect)
            if self.wave_telegraphs and self.wave.get("boss"):
                enemy_targets = [e for e in enemy_targets if not (
                    e.signature and e.signature.blocked(self, player, ability_id))]
            ally_targets = self._effect_ally_targets_locked(player, target, effect)
            if dark.apply(self, player, enemy_targets, ability_id, effect, amount, now, False):
                continue
            if effect["type"] == "conjure_food":
                def resolve(point):
                    self._clamp_actor_to_arena_locked(point)
                    self._push_out_of_map_objects_locked(point)
                    return not self._line_of_sight_blocked_locked(player.x, player.z, point.x, point.z)
                self.ground_effects.extend(conjure_rolls(player, effect, now, resolve))
                continue
            if effect["type"] == "channel_damage":
                continue
            if effect["type"] == "damage":
                for enemy in enemy_targets:
                    self._damage_enemy_locked(player, enemy, amount, effect.get("school", "physical"), ability.get("threatMultiplier", 1), ability_id)
            elif effect["type"] == "execute_damage":
                for enemy in enemy_targets:
                    multiplier = effect.get("executeMultiplier", 2.5) if enemy.hp / max(1, enemy.max_health) <= effect.get("executeThreshold", 0.35) else 1
                    self._damage_enemy_locked(player, enemy, amount * multiplier, effect.get("school", "physical"), ability.get("threatMultiplier", 1), ability_id)
            elif effect["type"] == "backstep":
                for enemy in enemy_targets:
                    self._backstep_locked(player, enemy, effect)
                    self._damage_enemy_locked(player, enemy, amount, effect.get("school", "physical"), ability.get("threatMultiplier", 1), ability_id)
            elif effect["type"] == "charge":
                for enemy in enemy_targets[:1]:
                    player.charge = Charge(enemy.id, amount, ability["range"])
            elif effect["type"] == "dot":
                for target in enemy_targets:
                    dot = {
                        "sourceId": player.id,
                        "abilityId": ability_id,
                        "amount": amount,
                        "school": effect.get("school", "magical"),
                        "threatMultiplier": ability.get("threatMultiplier", 1),
                        "nextTick": now + effect.get("tickInterval", 1),
                        "endAt": now + effect.get("duration", 3),
                        "tickInterval": effect.get("tickInterval", 1),
                    }
                    target.dots = [existing for existing in target.dots if not (existing.get("sourceId") == player.id and existing.get("abilityId") == ability_id)]
                    target.dots.append(dot)
                    self._upsert_active_effect_locked(target, player.id, ability_id, "debuff", effect.get("duration", 3), now)
                    self._emit_locked({"type": "status", "sourceId": player.id, "targetId": target.id, "abilityId": ability_id, "status": "burning", "duration": effect.get("duration", 3)})
            elif effect["type"] == "slow":
                for target in enemy_targets:
                    tactics.add_slow(target, effect.get("slowPercent", 0.3), effect.get("duration", 3), now)
                    self._upsert_active_effect_locked(target, player.id, ability_id, "debuff", effect.get("duration", 3), now)
                    self._emit_locked({"type": "status", "sourceId": player.id, "targetId": target.id, "abilityId": ability_id, "status": "slowed", "duration": effect.get("duration", 3)})
            elif effect["type"] == "root":
                for enemy in enemy_targets:
                    if enemy.id in self.enemies and not tactics.protected(enemy, now):
                        tactics.status(self, player, enemy, ability_id, effect["duration"], now, False, "debuff")
            elif effect["type"] == "stun":
                for target in enemy_targets:
                    self._stun_enemy_locked(player, target, ability_id, effect.get("duration", 2), now)
            elif effect["type"] == "heal" and effect.get("jumps"):
                tactics.chain_heal(self, player, target, effect, amount, now, False)
            elif effect["type"] == "heal":
                for target in ally_targets:
                    if target.dead or (target is player and effect.get("excludeCaster")):
                        continue
                    healed = self._heal_amount_locked(target, amount)
                    target.hp += healed
                    combat_stats.credit_healing(player, target, healed)
                    self._healing_threat_locked(player, healed)
                    self._emit_locked({"type": "heal", "sourceId": player.id, "targetId": target.id, "amount": round(healed, 1), "school": "holy", "abilityId": ability_id})
            elif effect["type"] == "heal_percent":
                for target in ally_targets:
                    if target.dead:
                        continue
                    healed = self._heal_amount_locked(target, target.stats["maxHealth"] * effect.get("percent", 0))
                    target.hp += healed
                    combat_stats.credit_healing(player, target, healed)
                    self._healing_threat_locked(player, healed)
                    self._emit_locked({"type": "heal", "sourceId": player.id, "targetId": target.id, "amount": round(healed, 1), "school": "holy", "abilityId": ability_id})
            elif effect["type"] == "hot":
                for target in ally_targets:
                    hot = {"sourceId": player.id, "abilityId": ability_id, "amount": amount, "nextTick": now + effect.get("tickInterval", 1), "endAt": now + effect.get("duration", 4), "tickInterval": effect.get("tickInterval", 1)}
                    target.hots = [existing for existing in target.hots if not (existing.get("sourceId") == player.id and existing.get("abilityId") == ability_id)]
                    target.hots.append(hot)
                    self._upsert_active_effect_locked(target, player.id, ability_id, "buff", effect.get("duration", 4), now)
                    self._emit_locked({"type": "status", "sourceId": player.id, "targetId": target.id, "abilityId": ability_id, "status": "renewing", "duration": effect.get("duration", 4)})
            elif effect["type"] == "revive":
                for target in ally_targets:
                    if not target.dead:
                        continue
                    target.dead = False
                    target.death_recap.clear()
                    target.hp = max(1, min(target.stats.get("maxHealth", 1), amount))
                    combat_stats.credit_healing(player, target, target.hp)
                    self._emit_locked({"type": "heal", "sourceId": player.id, "targetId": target.id, "amount": round(target.hp, 1), "school": "holy"})
                    self._emit_locked({"type": "status", "sourceId": player.id, "targetId": target.id, "abilityId": ability_id, "status": "revived", "duration": 1.5})
            elif effect["type"] == "shield":
                # Co-op handles immunity independently in _damage_player_locked.
                # Keep ordinary barriers and their timers separate from the block.
                if ability_id == tactics.ICE_BLOCK:
                    continue
                if ability_id == tactics.FROST_SHIELD:
                    tactics.grant_frost_shield(self, player, amount, effect["duration"], now, False)
                    continue
                for target in ally_targets:
                    if amount >= target.shield:
                        target.shield_ability = ability_id
                    target.shield = max(target.shield, amount)
                    target.shield_until = max(target.shield_until, now + effect.get("duration", 6))
                    self._upsert_active_effect_locked(target, player.id, ability_id, "buff", effect.get("duration", 6), now)
                    self._emit_locked({"type": "status", "sourceId": player.id, "targetId": target.id, "abilityId": ability_id, "status": "shielded", "duration": effect.get("duration", 6)})
            elif effect["type"] == "stat_buff":
                tactics.apply_stats(self, player, player, ability_id, {effect["stat"]: effect["multiplier"]},
                                    effect["duration"], now, False)
            elif effect["type"] == "immobilize":
                player.input = {}
                player.direction = None
                player.stat_buffs.append({"endAt": now + effect.get("duration", 4), "abilityId": ability_id})
                self._upsert_active_effect_locked(player, player.id, ability_id, "buff", effect.get("duration", 4), now)
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "immobilized", "duration": effect.get("duration", 4)})
            elif effect["type"] == "resource":
                player.resource = min(player.stats.get("maxResource", 100), player.resource + amount)
            elif effect["type"] == "auto_haste":
                player.auto_attack_haste_multiplier = max(player.auto_attack_haste_multiplier, effect.get("multiplier", 1))
                player.auto_attack_haste_until = max(player.auto_attack_haste_until, now + effect.get("duration", 3))
                hasted_interval = player.stats["autoAttackInterval"] / player.auto_attack_haste_multiplier
                player.auto_attack_at = min(player.auto_attack_at, now + hasted_interval)
                self._upsert_active_effect_locked(player, player.id, ability_id, "buff", effect.get("duration", 3), now)
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "hasted", "duration": effect.get("duration", 3)})
            elif effect["type"] == "trap":
                self._ground_effect_seq += 1
                self.ground_effects.append({
                    "id": f"ground_{self._ground_effect_seq}",
                    "type": "trap",
                    "sourceId": player.id,
                    "abilityId": ability_id,
                    "x": player.x,
                    "z": player.z,
                    "radius": effect.get("radius", 2.0),
                    "damage": amount,
                    "school": effect.get("school", "physical"),
                    "stunDuration": effect.get("stunDuration", 1.5),
                    "expiresAt": now + effect.get("duration", 12),
                })
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "trap_armed", "duration": effect.get("duration", 12)})
            elif effect["type"] == "stealth":
                duration = effect.get("duration", 5)
                player.stealth_until = max(player.stealth_until, now + duration)
                # Vanish must also stop the queued auto attack. Otherwise a
                # nearby target can reveal the rogue again on the next tick.
                player.target_id = None
                player.auto_attack_at = now + player.stats.get("autoAttackInterval", 1.4)
                self._upsert_active_effect_locked(player, player.id, ability_id, "buff", duration, now)
                for enemy in self.enemies.values():
                    enemy.threat[player.id] = 0
                    if enemy.target_id == player.id:
                        enemy.target_id = None
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "vanished", "duration": duration})
            elif effect["type"] == "shapeshift":
                self._apply_shapeshift_locked(player, effect)
                player.active_effects = [active for active in player.active_effects if not active.get("permanent")]
                if player.shapeshift_form:
                    self._upsert_active_effect_locked(player, player.id, ability_id, "buff", None, now)
                status = f"{player.shapeshift_form}_form" if player.shapeshift_form else "humanoid_form"
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": status, "duration": 0})
            elif effect["type"] == "aura_damage":
                player.auras.append({
                    "abilityId": ability_id,
                    "amount": amount,
                    "school": effect.get("school", "physical"),
                    "radius": effect.get("radius", 2.6),
                    "threatMultiplier": ability.get("threatMultiplier", 1),
                    "nextTick": now,
                    "endAt": now + effect.get("duration", 3),
                    "tickInterval": effect.get("tickInterval", 0.5),
                })
                self._upsert_active_effect_locked(player, player.id, ability_id, "buff", effect.get("duration", 3), now)
                ground_effect_type = effect.get("groundEffectType")
                if ground_effect_type:
                    self._ground_effect_seq += 1
                    self.ground_effects.append({
                        "id": f"ground_{self._ground_effect_seq}",
                        "type": ground_effect_type,
                        "sourceId": player.id,
                        "abilityId": ability_id,
                        "x": player.x,
                        "z": player.z,
                        "radius": effect.get("radius", 2.6),
                        "expiresAt": now + effect.get("duration", 3),
                    })
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "spinning", "duration": effect.get("duration", 3)})
            elif effect["type"] == "totem":
                self._summon_totem_locked(player, ability_id, effect)
            elif effect["type"] == "chain_lightning":
                self._chain_lightning_locked(player, ability, target, effect)
            elif effect["type"] == "disengage":
                distance = effect.get("distance", 6)
                player.x -= math.sin(player.facing) * distance
                player.z -= math.cos(player.facing) * distance
                self._clamp_actor_to_arena_locked(player)
                self._push_out_of_map_objects_locked(player)
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "disengage", "duration": 0.4})
            elif effect["type"] == "blink":
                distance = effect.get("distance", 7)
                player.x += math.sin(player.facing) * distance
                player.z += math.cos(player.facing) * distance
                self._clamp_actor_to_arena_locked(player)
                self._push_out_of_map_objects_locked(player)
                self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "blinked", "duration": 0.4})
            elif effect["type"] == "pull_ally":
                for ally in ally_targets[:1]:
                    if ally is player:
                        continue
                    dx, dz = ally.x - player.x, ally.z - player.z
                    distance = math.hypot(dx, dz) or 1
                    stop = effect.get("stopDistance", 1.5)
                    ally.x = player.x + dx / distance * stop
                    ally.z = player.z + dz / distance * stop
                    self._push_out_of_map_objects_locked(ally)
                    self._emit_locked({"type": "status", "sourceId": player.id, "targetId": ally.id, "abilityId": ability_id, "status": "gripped", "duration": 0.5})
            elif effect["type"] == "knockback":
                for enemy in enemy_targets:
                    self._interrupt_enemy_locked(enemy, "knockback")
                    dx, dz = enemy.x - player.x, enemy.z - player.z
                    distance = math.hypot(dx, dz) or 1
                    enemy.x += dx / distance * effect.get("distance", 4)
                    enemy.z += dz / distance * effect.get("distance", 4)
                    self._clamp_actor_to_arena_locked(enemy)
                    self._push_out_of_map_objects_locked(enemy)
            elif effect["type"] in ("cone_damage", "cone_slow"):
                targets = self._cone_enemy_targets_locked(player, effect)
                if effect["type"] == "cone_damage":
                    for enemy in targets:
                        self._damage_enemy_locked(player, enemy, amount, effect.get("school", "frost"), ability.get("threatMultiplier", 1), ability_id)
                else:
                    for enemy in targets:
                        tactics.add_slow(enemy, effect.get("slowPercent", 0.45), effect.get("duration", 3), now)
                        self._upsert_active_effect_locked(enemy, player.id, ability_id, "debuff", effect.get("duration", 3), now)
                        self._emit_locked({"type": "status", "sourceId": player.id, "targetId": enemy.id, "abilityId": ability_id, "status": "slowed", "duration": effect.get("duration", 3)})

    def _cast_ground_ability_locked(self, player: Player, ability_id: str, position: dict[str, Any] | None) -> None:
        coordinates = ground_coordinates(position)
        if coordinates is None:
            return
        x, z = coordinates
        ability = self.abilities[ability_id]
        distance = math.hypot(x - player.x, z - player.z)
        if not self._inside_arena_locked(x, z):
            return self._reject_cast_locked(player, ability_id, "bounds")
        if distance > ability.get("range", 0):
            return self._reject_cast_locked(player, ability_id, "range")
        if self._line_of_sight_blocked_locked(player.x, player.z, x, z):
            return self._reject_cast_locked(player, ability_id, "sight")
        now = time.monotonic()
        cost = self._ability_cost_locked(player, ability)
        if player.dead or player.resource < cost or now < player.global_cooldown_until or now < player.cooldowns.get(ability_id, 0):
            return
        player.resource -= cost
        cdr = player.stats.get("cooldownReduction", 0.0)
        player.cooldowns[ability_id] = now + ability["cooldown"] * (1 - cdr)
        if ability.get("globalCooldown"):
            player.global_cooldown_until = now + self.constants["globalCooldown"] * (1 - cdr)
        player.facing = math.atan2(x - player.x, z - player.z)
        self._emit_locked({"type": "cast_complete", "sourceId": player.id, "abilityId": ability_id, "x": x, "z": z})
        for effect in ability.get("effects", []):
            scaling = effect.get("scaling", {}) or {}
            amount = effect.get("amount", 0) + player.stats.get(scaling.get("stat", ""), 0) * scaling.get("coefficient", 0)
            if effect.get("type") == "ground_impact":
                player.charge = HeroicLeap(player.x, player.z, x, z, amount)
                return
            if effect.get("type") != "ground_aoe":
                continue
            self._ground_effect_seq += 1
            self.ground_effects.append({
                "id": f"blizzard_{self._ground_effect_seq}", "type": effect.get("groundEffectType", "blizzard"),
                "sourceId": player.id, "abilityId": ability_id, "x": x, "z": z,
                "radius": effect.get("radius", 5), "damage": amount, "school": effect.get("school", "frost"),
                "slowPercent": effect.get("slowPercent", 0.45), "slowDuration": effect.get("slowDuration", 1.4),
                "nextTick": now, "tickInterval": effect.get("tickInterval", 0.7), "expiresAt": now + effect.get("duration", 6),
            })

    def _cone_enemy_targets_locked(self, player: Player, effect: dict[str, Any]) -> list[Enemy]:
        radius = effect.get("radius", 7.0)
        half_angle = math.radians(effect.get("angle", 70) / 2)
        forward_x, forward_z = math.sin(player.facing), math.cos(player.facing)
        targets = []
        for enemy in self.enemies.values():
            dx, dz = enemy.x - player.x, enemy.z - player.z
            distance = math.hypot(dx, dz)
            if distance > radius + enemy.hit_radius or self._line_of_sight_blocked_locked(player.x, player.z, enemy.x, enemy.z):
                continue
            if not distance:
                if enemy.hit_radius:
                    targets.append(enemy)
                continue
            dot = max(-1.0, min(1.0, (dx * forward_x + dz * forward_z) / distance))
            gap = math.acos(dot) - half_angle
            if gap <= 0:
                targets.append(enemy)
            elif enemy.hit_radius:
                # Project onto the nearer finite side of the cone. This also
                # handles grazes of a corner, without extending the cone tip.
                along = distance * math.cos(gap)
                nearest = max(0., min(radius, along))
                if math.hypot(along - nearest, distance * math.sin(gap)) <= enemy.hit_radius:
                    targets.append(enemy)
        return targets

    def _backstep_locked(self, player: Player, enemy: Enemy, effect: dict[str, Any]) -> None:
        if not enemy.boss:
            enemy.flanked_by = player.id
            enemy.turn_after = time.monotonic() + 0.45
        forward_x = math.sin(enemy.facing)
        forward_z = math.cos(enemy.facing)
        distance = effect.get("behindDistance", 1.35) + enemy.hit_radius
        player.x = enemy.x - forward_x * distance
        player.z = enemy.z - forward_z * distance
        self._push_out_of_map_objects_locked(player)
        self._clamp_actor_to_arena_locked(player)
        dx = enemy.x - player.x
        dz = enemy.z - player.z
        player.facing = math.atan2(dx, dz)

    def _advance_charge_locked(self, player: Player, dt: float) -> None:
        charge = player.charge
        enemy = self.enemies.get(charge.target_id)
        if (not enemy or self._line_of_sight_blocked_locked(player.x, player.z, enemy.x, enemy.z)
                or enemy.signature and enemy.signature.blocked(self, player, "warrior_charge")):
            player.charge = None
            return
        ability_id = "warrior_charge"
        ability = self.abilities[ability_id]
        effect = ability["effects"][0]
        charge.advance(player, enemy, effect, dt)
        self._push_out_of_map_objects_locked(player)
        self._clamp_actor_to_arena_locked(player)
        if self._target_distance(player, enemy) > effect["stopDistance"] + .01:
            if charge.remaining <= 0:
                player.charge = None
            return
        player.charge = None
        self._emit_locked({"type": "cast_complete", "sourceId": player.id, "targetId": enemy.id, "abilityId": ability_id})
        self._stun_enemy_locked(player, enemy, ability_id, effect.get("stunDuration", 0), time.monotonic())
        self._damage_enemy_locked(player, enemy, charge.amount, effect["school"], ability["threatMultiplier"], ability_id)

    @staticmethod
    def _is_stealthed_locked(player: Player, now: float) -> bool:
        return now < player.stealth_until

    @staticmethod
    def _ability_breaks_stealth_locked(ability: dict[str, Any]) -> bool:
        return any(effect.get("type") != "stealth" for effect in ability.get("effects", []))

    def _break_stealth_locked(self, player: Player) -> None:
        if player.stealth_until > time.monotonic():
            player.stealth_until = 0
            self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "status": "revealed", "duration": 0})

    def _apply_shapeshift_locked(self, player: Player, effect: dict[str, Any]) -> None:
        old_max = max(1, player.stats.get("maxHealth", 1))
        hp_ratio = min(1, player.hp / old_max)
        previous_form = player.shapeshift_form
        self._clear_shapeshift_locked(player)
        form = effect.get("form")
        if form and previous_form == form:
            player.hp = min(player.stats.get("maxHealth", old_max), max(1, player.stats.get("maxHealth", old_max) * hp_ratio))
            player.auto_attack_at = min(player.auto_attack_at, time.monotonic() + player.stats.get("autoAttackInterval", 1.4))
            return
        if not form:
            player.hp = min(player.stats.get("maxHealth", old_max), max(1, player.stats.get("maxHealth", old_max) * hp_ratio))
            player.auto_attack_at = min(player.auto_attack_at, time.monotonic() + player.stats.get("autoAttackInterval", 1.4))
            return
        player.shapeshift_form = form
        self._set_stance_stats_locked(player, effect)
        player.stats["critChance"] = max(0, player.stats.get("critChance", 0))
        player.hp = min(player.stats.get("maxHealth", old_max), max(1, player.stats.get("maxHealth", old_max) * hp_ratio))
        player.auto_attack_at = min(player.auto_attack_at, time.monotonic() + player.stats.get("autoAttackInterval", 1.4))

    def _clear_shapeshift_locked(self, player: Player) -> None:
        if not player.shapeshift_form:
            return
        player.shapeshift_form = None
        self._set_stance_stats_locked(player, None)

    def _set_stance_stats_locked(self, player: Player, effect: dict | None) -> None:
        # Reverse the previous stance under any buffs that are still active.
        # This leaves permanent upgrades and relic swaps intact.
        for stat, add in player.stance_adds.items():
            player.stats[stat] -= add * tactics.stat_factor(player, stat)
        for stat, multiplier in player.stance_multipliers.items():
            player.stats[stat] /= multiplier
        player.stance_multipliers = dict(effect.get("statMultipliers", {})) if effect else {}
        player.stance_adds = dict(effect.get("statAdds", {})) if effect else {}
        if effect and self.mastery_enabled and effect.get("armorGrowth"):
            player.stance_adds["armor"] += (player.level - 1) * effect["armorGrowth"]
        for stat, multiplier in player.stance_multipliers.items():
            player.stats[stat] *= multiplier
        for stat, add in player.stance_adds.items():
            player.stats[stat] += add * tactics.stat_factor(player, stat)

    def _tick_ground_effects_locked(self, now: float) -> None:
        if self.duel:
            self.duel._tick_ground_effects_locked(now)
            return self.duel.resolve_deaths()
        for effect in list(self.ground_effects):
            if effect.get("telegraph"):
                continue
            if now >= effect["expiresAt"]:
                self.ground_effects.remove(effect)
                continue
            if effect.get("type") == "cinnamon_roll":
                source = self.players.get(effect["sourceId"])
                if source:
                    collect_roll(self, effect, source, now, lambda p: not self._line_of_sight_blocked_locked(
                        p.x, p.z, effect["x"], effect["z"]))
                continue
            if effect.get("type") == "trap":
                source = self.players.get(effect.get("sourceId", ""))
                if not source or source.dead:
                    continue
                for enemy in list(self.enemies.values()):
                    if enemy.signature and enemy.signature.takeoff is not None:
                        continue
                    if self._edge_distance(effect["x"], effect["z"], enemy) > effect["radius"]:
                        continue
                    self._damage_enemy_locked(source, enemy, effect.get("damage", 0), effect.get("school", "physical"), 0.8, effect.get("abilityId", "hunter_snare_trap"))
                    self._stun_enemy_locked(source, enemy, effect.get("abilityId", "trap"),
                                            effect.get("stunDuration", 1.5), now)
                    if effect in self.ground_effects:
                        self.ground_effects.remove(effect)
                    break
            elif effect.get("type") == "totem":
                self._tick_totem_locked(effect, now)
            elif effect.get("type") in ("blizzard", "volley", "flamestrike"):
                if now < effect.get("nextTick", now):
                    continue
                source = self.players.get(effect.get("sourceId", ""))
                if source and not source.dead:
                    for enemy in list(self.enemies.values()):
                        if self._edge_distance(effect["x"], effect["z"], enemy) > effect["radius"]:
                            continue
                        self._damage_enemy_locked(source, enemy, effect["damage"], effect.get("school", "frost"), 1.0, effect.get("abilityId"))
                        if enemy.id in self.enemies:
                            if effect.get("slowPercent"):
                                tactics.add_slow(enemy, effect["slowPercent"], effect.get("slowDuration", 1.4), now)
                                self._upsert_active_effect_locked(enemy, source.id, effect.get("abilityId", "ground_slow"), "debuff", effect.get("slowDuration", 1.4), now)
                effect["nextTick"] = now + effect.get("tickInterval", 0.7)

        # Process traps, stuns and killing blows before resolving any hostile shapes.
        self._resolve_warnings_locked(now)

    def _summon_totem_locked(self, player: Player, ability_id: str, effect: dict[str, Any]) -> None:
        # A player can keep up to one of each totem type at once (healing / searing / earthbind). Recasting the same type replaces the old one.
        totem_type = effect.get("totemType", "healing")
        same_type = [e for e in self.ground_effects if e.get("type") == "totem" and e.get("sourceId") == player.id and e.get("totemType") == totem_type]
        for old in same_type:
            if old in self.ground_effects:
                self.ground_effects.remove(old)
        now = time.monotonic()
        self._ground_effect_seq += 1
        totem = {
            "id": f"totem_{self._ground_effect_seq}",
            "type": "totem",
            "totemType": totem_type,
            "sourceId": player.id,
            "abilityId": ability_id,
            "x": player.x,
            "z": player.z,
            "radius": effect.get("radius", 6.0),
            "expiresAt": now + effect.get("duration", 15),
            "nextTick": now + effect.get("tickInterval", 1.0),
            "tickInterval": effect.get("tickInterval", 1.0),
            "duration": effect.get("duration", 15),
            "tickCount": 0,
        }
        if totem_type == "healing":
            totem["healAmount"] = effect.get("healAmount", 8)
            totem["healScaling"] = effect.get("healScaling", {})
        elif totem_type == "searing":
            totem["damageAmount"] = effect.get("damageAmount", 9)
            totem["damageScaling"] = effect.get("damageScaling", {})
            totem["school"] = effect.get("school", "fire")
        elif totem_type == "earthbind":
            totem["slowPercent"] = effect.get("slowPercent", 0.4)
            totem["slowDuration"] = effect.get("slowDuration", 1.5)
        self.ground_effects.append(totem)
        self._emit_locked({"type": "status", "sourceId": player.id, "targetId": player.id, "abilityId": ability_id, "status": "totem_summoned", "duration": effect.get("duration", 15)})

    def _tick_totem_locked(self, effect: dict[str, Any], now: float) -> None:
        if now < effect.get("nextTick", now):
            return
        source = self.players.get(effect.get("sourceId", ""))
        if not source or source.dead:
            return
        totem_type = effect.get("totemType", "healing")
        radius = effect.get("radius", 6.0)
        if totem_type == "healing":
            heal_base = effect.get("healAmount", 8)
            scaling = effect.get("healScaling", {}) or {}
            amount = heal_base + source.stats.get(scaling.get("stat", ""), 0) * scaling.get("coefficient", 0)
            # Pick the lowest-HP ally in range (or self if none present).
            candidates = [a for a in self.players.values() if self._is_present_locked(a) and not a.dead and math.hypot(a.x - effect["x"], a.z - effect["z"]) <= radius]
            if candidates:
                target = min(candidates, key=lambda a: a.hp / max(1, a.stats.get("maxHealth", 1)))
                healed = self._heal_amount_locked(target, amount)
                if healed > 0:
                    target.hp = min(target.stats.get("maxHealth", target.hp), target.hp + healed)
                    combat_stats.credit_healing(source, target, healed)
                    self._healing_threat_locked(source, healed)
                    self._emit_locked({"type": "heal", "sourceId": source.id, "targetId": target.id, "amount": round(healed, 1), "school": "nature"})
        elif totem_type == "searing":
            dmg_base = effect.get("damageAmount", 9)
            scaling = effect.get("damageScaling", {}) or {}
            amount = dmg_base + source.stats.get(scaling.get("stat", ""), 0) * scaling.get("coefficient", 0)
            # Pick the closest enemy in range.
            enemies_in_range = [e for e in self.enemies.values()
                                if self._edge_distance(effect["x"], effect["z"], e) <= radius
                                and not self._line_of_sight_blocked_locked(effect["x"], effect["z"], e.x, e.z)]
            if enemies_in_range:
                target = min(enemies_in_range, key=lambda e: self._edge_distance(effect["x"], effect["z"], e))
                self._damage_enemy_locked(source, target, amount, effect.get("school", "fire"), 1.0, effect.get("abilityId", "shaman_searing_totem"))
        elif totem_type == "earthbind":
            slow_pct = effect.get("slowPercent", 0.4)
            slow_dur = effect.get("slowDuration", 1.5)
            for enemy in list(self.enemies.values()):
                if self._edge_distance(effect["x"], effect["z"], enemy) > radius:
                    continue
                if self._line_of_sight_blocked_locked(effect["x"], effect["z"], enemy.x, enemy.z):
                    continue
                tactics.add_slow(enemy, slow_pct, slow_dur, now)
                self._upsert_active_effect_locked(enemy, source.id, effect.get("abilityId", "shaman_earthbind_totem"), "debuff", slow_dur, now)
        effect["nextTick"] = now + effect.get("tickInterval", 1.0)
        effect["tickCount"] = effect.get("tickCount", 0) + 1

    def _chain_lightning_locked(self, player: Player, ability: dict[str, Any], target: Any, effect: dict[str, Any]) -> None:
        if not isinstance(target, Enemy):
            return
        jumps_total = int(effect.get("jumps", 3))
        jump_range = effect.get("jumpRange", 8.0)
        falloff = effect.get("jumpFalloff", 0.7)
        amount_base = effect.get("amount", 30)
        scaling = effect.get("scaling", {}) or {}
        school = effect.get("school", "nature")
        # First hit on the explicit target
        hit = self.players.get(player.id)
        if hit is None:
            return
        # Use the player's precomputed effective amount: base + stat * coefficient (matches _finish_cast_locked)
        amount = amount_base + player.stats.get(scaling.get("stat", ""), 0) * scaling.get("coefficient", 0)
        # Path: target -> closest-in-range enemy -> ... up to jumps_total.
        visited: set[str] = set()
        current = target
        for i in range(jumps_total + 1):
            if current is None or current.id in visited:
                break
            visited.add(current.id)
            self._damage_enemy_locked(player, current, amount, school, ability.get("threatMultiplier", 1.0), ability.get("id", "shaman_chain_lightning"))
            if current.id not in self.enemies:
                break
            # find next hop: closest enemy to `current` within jump_range, not yet visited
            next_hop = None
            best_dist = jump_range
            for enemy in self.enemies.values():
                if enemy.id in visited:
                    continue
                d = self._target_distance(current, enemy)
                if d <= best_dist:
                    best_dist = d
                    next_hop = enemy
            current = next_hop
            amount *= falloff
            if current is None:
                break

    def _effect_enemy_targets_locked(self, player: Player, target: Any, effect: dict[str, Any]) -> list[Enemy]:
        radius = effect.get("radius")
        center = player if effect.get("center") == "caster" else target
        if radius is None:
            return [target] if isinstance(target, Enemy) else []
        return [enemy for enemy in self.enemies.values() if self._target_distance(center, enemy) <= radius
                and not self._line_of_sight_blocked_locked(center.x, center.z, enemy.x, enemy.z)]

    def _effect_ally_targets_locked(self, player: Player, target: Any, effect: dict[str, Any]) -> list[Player]:
        radius = effect.get("radius")
        center = player if effect.get("center") == "caster" else target
        if radius is None:
            return [target] if isinstance(target, Player) else []
        return [ally for ally in self.players.values() if self._is_present_locked(ally) and self._distance(center, ally) <= radius]

    @staticmethod
    def _upsert_active_effect_locked(target: Player | Enemy, source_id: str, ability_id: str, kind: str, duration: float | None, now: float) -> None:
        """Refresh an effect from the same source; other casters retain their own instance."""
        target.active_effects = [
            active for active in target.active_effects
            if not (active.get("sourceId") == source_id and active.get("abilityId") == ability_id and active.get("kind") == kind)
        ]
        target.active_effects.append({
            "id": f"{kind}:{ability_id}:{source_id}",
            "abilityId": ability_id,
            "sourceId": source_id,
            "kind": kind,
            "startedAt": now,
            "endAt": now + duration if duration is not None else None,
            "duration": duration,
            "permanent": duration is None,
            "stacks": 1,
        })

    def _active_effects_dict(self, target: Player | Enemy, now: float) -> list[dict[str, Any]]:
        target.active_effects = [active for active in target.active_effects if active.get("permanent") or now < active.get("endAt", 0)]
        if isinstance(target, Player) and target.shield <= 0:
            target.active_effects = [
                active for active in target.active_effects
                if active["abilityId"] in (tactics.ICE_BLOCK, tactics.FROST_SHIELD) or not any(
                    effect.get("type") == "shield" for effect in self.abilities.get(active.get("abilityId", ""), {}).get("effects", []))
            ]
        return [
            {
                "id": active.get("id") or f'{active["kind"]}:{active["abilityId"]}:{active["sourceId"]}',
                "abilityId": active["abilityId"],
                "sourceId": active["sourceId"],
                "kind": active["kind"],
                "duration": active.get("duration"),
                "remaining": None if active.get("permanent") else max(0, round(active["endAt"] - now, 1)),
                "permanent": bool(active.get("permanent")),
                "stacks": active.get("stacks", 1),
            }
            for active in target.active_effects
        ]

    def _tick_hots_locked(self, player: Player, now: float) -> None:
        for hot in list(player.hots):
            if hot["abilityId"] == "mage_conjure_food":
                healed = tick_roll(self, player, hot, now)
                if healed and hot["sourceId"] in self.players:
                    self._healing_threat_locked(self.players[hot["sourceId"]], healed)
                continue
            if now >= hot["endAt"]:
                player.hots.remove(hot)
                continue
            if now >= hot["nextTick"] and not player.dead:
                source = self.players.get(hot["sourceId"])
                healed = self._heal_amount_locked(player, hot["amount"])
                player.hp += healed
                combat_stats.credit_healing(source, player, healed)
                if source:
                    self._healing_threat_locked(source, healed)
                    self._emit_locked({"type": "heal", "sourceId": source.id, "targetId": player.id, "amount": round(healed, 1), "school": "holy"})
                hot["nextTick"] = now + hot["tickInterval"]

    def _tick_stat_buffs_locked(self, player: Player, now: float) -> None:
        for buff in list(player.stat_buffs):
            if now < buff["endAt"]:
                continue
            if "stat" not in buff:
                player.stat_buffs.remove(buff)
                continue
            stat = buff["stat"]
            old_health = player.stats["maxHealth"]
            player.stats[stat] /= buff["multiplier"]
            player.stat_buffs.remove(buff)
            tactics.cap_resources(player, old_health)

    def _tick_channel_cast_locked(self, player: Player, now: float) -> None:
        casting = player.casting
        if not casting or now < casting.get("channelNextTick", now + 1):
            return
        ability_id = casting.get("abilityId")
        ability = self.abilities.get(ability_id)
        if not ability:
            return
        target = self.enemies.get(casting.get("targetId") or "")
        if not target or self._target_distance(player, target) > ability.get("range", 0) or self._line_of_sight_blocked_locked(player.x, player.z, target.x, target.z):
            return
        for effect in ability.get("effects", []):
            if effect.get("type") != "channel_damage":
                continue
            amount = effect.get("amount", 0) + player.stats.get(effect.get("scaling", {}).get("stat", ""), 0) * effect.get("scaling", {}).get("coefficient", 0)
            self._damage_enemy_locked(player, target, amount, effect.get("school", "arcane"), ability.get("threatMultiplier", 1), ability_id)
            break
        casting["channelNextTick"] = now + casting.get("channelTickInterval", 0.5)

    def _tick_player_auras_locked(self, player: Player, now: float) -> None:
        for aura in list(player.auras):
            if now >= aura["endAt"]:
                player.auras.remove(aura)
                continue
            if now >= aura["nextTick"]:
                for enemy in list(self.enemies.values()):
                    if self._target_distance(player, enemy) <= aura["radius"] and not self._line_of_sight_blocked_locked(player.x, player.z, enemy.x, enemy.z):
                        self._damage_enemy_locked(player, enemy, aura["amount"], aura["school"], aura["threatMultiplier"], aura["abilityId"])
                aura["nextTick"] = now + aura["tickInterval"]

    def _incoming_hit_locked(self, player: Player, damage: float, now: float, *, heavy: bool = False,
                             melee: Enemy | None = None) -> float:
        if wave_pickups.active(player, "aegis", now):
            return 0
        damage = self._mitigate(damage, self._effective_armor(player, now))
        # A rolling window also handles staggered server ticks and curse damage.
        maximum = player.stats["maxHealth"]
        player.recent_hits = [(at, hit) for at, hit in player.recent_hits if now - at < .75]
        room = (self.heavy_burst_limit if heavy else .56) * maximum - sum(hit for _, hit in player.recent_hits)
        bounded = min(damage, (self.heavy_hit_limit if heavy else .40) * maximum, max(0, room))
        if bounded <= 0 or self._is_ice_blocked_locked(player, now):
            return 0
        if melee:
            tactics.frost_shield_slow(self, player, melee, now, False)
        player.recent_hits.append((now, bounded))
        return self._damage_player_locked(player, bounded)

    @staticmethod
    def _damage_player_locked(player: Player, damage: float) -> float:
        now = time.monotonic()
        if Game._is_ice_blocked_locked(player, now) or wave_pickups.active(player, "aegis", now):
            return 0
        damage = player.bond.mitigate(damage)
        damage = tactics.absorb_frost(player, damage, now)
        absorbed = min(player.shield, damage)
        player.shield -= absorbed
        if player.shield <= 0:
            player.shield_until = 0
        remaining = damage - absorbed
        dark.shorten_siphon(player, remaining, now)
        player.hp = max(0, player.hp - remaining)
        return remaining

    @staticmethod
    def _is_ice_blocked_locked(player: Player, now: float) -> bool:
        return any(buff.get("abilityId") == tactics.ICE_BLOCK and now < buff.get("endAt", 0) for buff in player.stat_buffs)

    def _heal_amount_locked(self, player: Player, amount: float) -> float:
        return min(amount, player.stats.get("maxHealth", player.hp) - player.hp)

    def _healing_threat_locked(self, healer: Player, healed: float) -> None:
        if healed <= 0:
            return
        # Split threat only among engaged enemies who know or can see the healer.
        # Idle sentries must never bank hidden threat for a later encounter.
        now = time.monotonic()
        engaged = [e for e in self.enemies.values() if e.alerted and (
            e.target_id == healer.id or e.threat.get(healer.id, 0) > 0 or self._enemy_can_see_locked(e, healer, now))]
        if not engaged:
            return
        amount = healed * self.constants["healingThreatMultiplier"] / len(engaged)
        for enemy in engaged:
            enemy.threat[healer.id] = enemy.threat.get(healer.id, 0) + amount

    def _damage_enemy_locked(self, player: Player, enemy: Enemy, raw: float, school: str, threat_multiplier: float, ability_id: str | None = None) -> None:
        # A previous hit in the same AoE may have already killed it via Storm.
        if enemy.hp <= 0:
            return
        now = time.monotonic()
        if self.duel:
            self.duel._damage_locked(player, enemy, raw, school, ability_id)
            return self.duel.resolve_deaths()
        if tactics.protected(enemy, now) or enemy.signature and enemy.signature.blocked(self, player, ability_id):
            return
        raw *= tactics.damage_factor(self, player, ability_id)
        storm_base = raw
        if wave_pickups.active(player, "fury", now):
            raw *= 4
        mark = .05 if tactics.active(enemy, tactics.MARK, now, player.id) else 0
        critical = random.random() < player.stats.get("critChance", 0) + mark
        damage = self._mitigate(raw * (player.stats.get("critMultiplier", 1.5) if critical else 1), enemy.armor)
        if ability_id == "deathknight_plague_presence":
            damage, critical = raw, False
        tactics.damaged(self, player, enemy, min(enemy.hp, damage), ability_id, now, False)
        enemy.hp = max(0, enemy.hp - damage)
        player.damage_dealt += damage
        player.wave_damage += damage
        self._check_wave_leader_locked()
        if critical and damage > player.biggest_hit:
            player.biggest_hit = damage
        if not self._is_stealthed_locked(player, now):
            if not enemy.alerted:
                enemy.alerted = True
                enemy.target_id = player.id
                self._emit_locked({"type": "enemy_alert", "sourceId": enemy.id, "targetId": player.id})
            if combat_stats.is_tank(player):
                threat_multiplier *= self.constants["tankThreatMultiplier"]
                if ability_id in self.abilities:
                    threat_multiplier *= self.abilities[ability_id].get("extraTankThreat", 1)
            # Taunting Blow can recover a lost boss even late in a fight.
            base = max(enemy.threat.values(), default=0) if ability_id == "warrior_taunting_blow" else enemy.threat.get(player.id, 0)
            enemy.threat[player.id] = base + damage * threat_multiplier
            if not enemy.casting and now >= enemy.stun_until:
                target = self._enemy_target_locked(enemy, now)
                enemy.target_id = target.id if target else None
        if player.class_id == "warrior":
            player.resource = min(player.stats["maxResource"], player.resource + damage * 0.25 + 4)
        self._emit_locked({"type": "damage", "sourceId": player.id, "targetId": enemy.id, "amount": round(damage, 1), "school": school, "abilityId": ability_id, "critical": critical})
        if enemy.hp <= 0:
            self._kill_enemy_locked(enemy.id, player.id)
        if player.wave_buffs and ability_id != "wave_storm":
            wave_pickups.chain(self, player, enemy, storm_base, now)

    def _tick_dots_locked(self, enemy: Enemy, now: float) -> None:
        for dot in list(enemy.dots):
            if now >= dot["endAt"]:
                enemy.dots.remove(dot)
                continue
            if now >= dot["nextTick"]:
                source = self.players.get(dot["sourceId"])
                if source and not source.dead:
                    self._damage_enemy_locked(source, enemy, dot["amount"], dot["school"], dot["threatMultiplier"], dot.get("abilityId"))
                    if "ticks" in dot:
                        dot["ticks"] -= 1
                        if not dot["ticks"]:
                            enemy.dots.remove(dot)
                    if enemy.id not in self.enemies:
                        return
                dot["nextTick"] = now + dot["tickInterval"]

    def _kill_enemy_locked(self, enemy_id: str, killer_id: str | None = None) -> None:
        enemy = self.enemies.pop(enemy_id, None)
        if not enemy:
            return
        if self.duel:
            self.duel.players.pop(enemy_id, None)
        if self.wave_telegraphs:
            self.pickups.on_kill(self, enemy, time.monotonic())
        self._remove_warnings_locked(enemy_id)
        if enemy.boss:
            self._boss_slain = True
        if self.wave_telegraphs and not self.duel and (enemy.linked_to or enemy.signature):
            wave_bosses.release(self, enemy)
        event = {"type": "death", "targetId": enemy_id}
        if killer_id and killer_id in self.players:
            killer = self.players[killer_id]
            killer.kills += 1
            killer.kill_streak += 1
            event.update(sourceId=killer_id, firstBlood=not self.first_blood,
                         streak=killer.kill_streak, killerClass=killer.class_id)
            self.first_blood = True
        for player in self.players.values():
            if player.target_id == enemy_id:
                player.target_id = None
            self._give_xp_locked(player, enemy.xp)
        self._emit_locked(event)
        self.wave["aliveEnemies"] = len(self.enemies)
        if not self.enemies and self.match_state == "running" and self.wave.get("state") != "break":
            now = time.monotonic()
            pending = self.wave_event and (self.wave_event.kind == "skyfire" or self.wave_event.reserves)
            if not pending and (not self.survival or not self.survival.remaining(now)):
                self._clear_wave_locked(now)

    def _clear_wave_locked(self, now: float) -> None:
        self._end_duel_locked()
        self.survival = None
        self._end_wave_event_locked()
        self._remove_warnings_locked("arena")
        for player in self.players.values():
            self._clear_player_dots_locked(player)
        self._heal_survivors_for_wave_clear_locked()
        self._award_wave_locked()
        self.wave["nextWaveAt"] = now + self.constants["waveBreakDuration"]
        self.wave["state"] = "break"

    def _award_wave_locked(self) -> None:
        players = [p for p in self.players.values() if self._is_present_locked(p)]
        rank = self.wave.get("rank", self.wave["number"])
        for player in players:
            player.legacy.clear_wave(player, rank, self._boss_slain, len(players), self.abilities)
            if player.mastery_enabled:
                self.profiles.save(player)
        self._boss_slain = False

    def _heal_survivors_for_wave_clear_locked(self) -> None:
        for player in self.players.values():
            if not self._is_present_locked(player) or player.dead:
                continue
            max_health = player.stats.get("maxHealth", 1)
            amount = max_health * 0.15
            healed = min(amount, max_health - player.hp)
            if healed <= 0:
                continue
            player.hp += healed
            self._emit_locked({"type": "heal", "sourceId": player.id, "targetId": player.id, "amount": round(healed, 1), "school": "nature", "abilityId": "wave_clear_heal"})

    def _level_xp(self, level: int) -> int:
        if level >= self.constants["maxLevel"]:
            return 0
        early = self.constants["levelXp"]
        if level <= len(early):
            return early[level - 1]
        return early[-1] + (level - len(early)) * self.constants["levelXpStep"]

    def _give_xp_locked(self, player: Player, amount: int) -> None:
        if not self._is_present_locked(player) or player.level >= self.constants["maxLevel"]:
            return
        player.xp += amount
        previous = player.level
        while (required := self._level_xp(player.level)) and player.xp >= required:
            player.xp -= required
            player.level += 1
            growth = combat_stats.equipped_stats(player, self.classes[player.class_id or "warrior"], "statGrowth")
            if player.shapeshift_form == "bear" or player.bond.presence == "frost":
                key = combat_stats.TANK_STANCES[player.class_id]
                extra = self.abilities[key]["effects"][0]["armorGrowth"]
                player.stance_adds["armor"] += extra
                growth["armor"] += extra
            for stat, inc in growth.items():
                growth[stat] = inc * tactics.permanent_factor(player, stat)
                player.stats[stat] = player.stats.get(stat, 0) + growth[stat]
            player.hp = min(player.stats["maxHealth"], player.hp + growth.get("maxHealth", 0))
        if player.level >= self.constants["maxLevel"]:
            player.xp = 0
        if previous != player.level:
            player.pending_upgrade_count += player.level - previous
            player.pending_upgrades = self._level_choices_locked(player)

    def _choose_lobby_upgrade_locked(self, player: Player, upgrade_id: str) -> None:
        if self.match_state != "lobby" or player.lobby_upgrade_points <= 0:
            return
        upgrade = next((u for u in self.upgrades if u["id"] == upgrade_id), None)
        if not upgrade or (player.class_id == "rogue" and upgrade["stat"] == "maxResource"):
            return
        player.lobby_upgrade_points -= 1
        player.lobby_upgrades.append(upgrade)
        rebuild_lobby_stats(player)
        player.ready = False
        self._update_countdown_locked()

    def _reset_lobby_upgrades_locked(self, player: Player) -> None:
        if self.match_state != "lobby":
            return
        player.lobby_upgrade_points += len(player.lobby_upgrades)
        player.lobby_upgrades = []
        rebuild_lobby_stats(player)
        player.stat_buffs = []
        player.active_effects = []
        player.ready = False
        self._update_countdown_locked()

    def _level_choices_locked(self, player: Player) -> list[dict[str, Any]]:
        class_id = player.class_id or "warrior"
        # Limit repeated multipliers and cooldown reduction over 59 upgrades.
        limit = self.constants["maxStatRanks"]
        stat_choices = []
        for upgrade in self.upgrades:
            rank = player.stat_ranks.get(upgrade["id"], 0)
            if rank < limit and not (class_id == "rogue" and upgrade["stat"] == "maxResource"):
                stat_choices.append({**upgrade, "choiceType": "stat", "rank": rank, "maxRank": limit})
        spell_choices = [
            {
                "id": f"learn:{ability_id}",
                "name": f"Learn {ability['name']}",
                "choiceType": "spell",
                "abilityId": ability_id,
                "description": ability.get("description", "New class spell."),
            }
            for ability_id, ability in self.abilities.items()
            if ability.get("classId") == class_id and ability_id not in player.abilities and ability.get("learnable", True)
            and not ability.get("formSkill") and player.level >= ability.get("pveLevel", 1)
        ]
        return stat_choices + spell_choices

    def _choose_upgrade_locked(self, player: Player, upgrade_id: str) -> None:
        upgrade = next((u for u in player.pending_upgrades if u["id"] == upgrade_id), None)
        if not upgrade or (player.class_id == "rogue" and upgrade.get("stat") == "maxResource"):
            return
        if upgrade.get("choiceType") == "spell":
            ability_id = upgrade.get("abilityId")
            if ability_id in self.abilities and ability_id not in player.abilities:
                player.abilities.append(ability_id)
                used_slots = {
                    player.ability_slots.get(known_id, self.abilities[known_id]["slot"])
                    for known_id in player.abilities
                    if known_id != ability_id
                }
                free_slot = next((slot for slot in range(1, MAX_ABILITY_SLOTS + 1) if slot not in used_slots), None)
                if free_slot is not None:
                    player.ability_slots[ability_id] = free_slot
                else:
                    player.abilities.remove(ability_id)
        else:
            player.stat_ranks[upgrade_id] = player.stat_ranks.get(upgrade_id, 0) + 1
            stat = upgrade["stat"]
            old_auto_interval = player.stats.get("autoAttackInterval", 1.0)
            old_max_resource = player.stats.get("maxResource", 0)
            if upgrade["mode"] == "mult":
                player.stats[stat] = player.stats.get(stat, 0) * upgrade["value"]
            else:
                player.stats[stat] = player.stats.get(stat, 0) + upgrade["value"] * tactics.permanent_factor(player, stat)
            if stat == "maxHealth":
                player.hp = min(player.stats["maxHealth"], player.hp + 20)
            elif stat == "maxResource":
                gained_capacity = max(0, player.stats["maxResource"] - old_max_resource)
                player.resource = min(player.stats["maxResource"], player.resource + gained_capacity)
            elif stat == "autoAttackInterval" and old_auto_interval > 0:
                now = swing_clock(player, time.monotonic())
                remaining = max(0, player.auto_attack_at - now)
                player.auto_attack_at = now + remaining * player.stats[stat] / old_auto_interval
        player.pending_upgrade_count = max(0, player.pending_upgrade_count - 1)
        player.pending_upgrades = self._level_choices_locked(player) if player.pending_upgrade_count else []

    _ability_cost_locked = staticmethod(tactics.ability_cost)

    _ability_form_allowed_locked = staticmethod(tactics.form_allowed)

    def _cycle_target_locked(self, player: Player, ally: bool) -> None:
        if ally:
            ids = [p.id for p in self.players.values() if p.id != player.id and self._is_present_locked(p)]
            current = player.ally_target_id
            player.ally_target_id = self._next_id(ids, current) if ids else player.id
            player.target_id = None
        else:
            living = [e for e in self.enemies.values() if e.hp > 0
                      and (not self.duel or tactics.visible(player, e, time.monotonic()))]
            ids = [e.id for e in sorted(living, key=lambda e: self._target_distance(player, e))]
            player.target_id = self._next_id(ids, player.target_id) if ids else None
            player.ally_target_id = None

    @staticmethod
    def _next_id(ids: list[str], current: str | None) -> str | None:
        if not ids:
            return None
        if current not in ids:
            return ids[0]
        return ids[(ids.index(current) + 1) % len(ids)]

    @staticmethod
    def _distance(a: Any, b: Any) -> float:
        return math.hypot(a.x - b.x, a.z - b.z)

    @staticmethod
    def _edge_distance(x: float, z: float, target: Any) -> float:
        """Range to a target's selection circle. Other actors remain point targets."""
        distance = math.hypot(x - target.x, z - target.z)
        radius = getattr(target, "hit_radius", 0.)
        return max(0., distance - radius) if radius else distance

    def _target_distance(self, source: Any, target: Any) -> float:
        return self._edge_distance(source.x, source.z, target)

    def _inside_arena_locked(self, x, z, clearance=0.):
        floor = self.wave_event.floor if self.wave_event else None
        radius = self.constants["arenaRadius"] - clearance
        return floor.accepts(x, z, radius) if floor else math.hypot(x, z) <= radius

    def _clamp_actor_to_arena_locked(self, actor: Any) -> None:
        arena = self.constants["arenaRadius"] - 1
        if self.wave_event and self.wave_event.kind in ("rift", "flood"):
            self.wave_event.floor.project(actor, arena)
            return
        distance = math.hypot(actor.x, actor.z)
        if distance > arena:
            actor.x *= arena / distance
            actor.z *= arena / distance

    _mitigate = staticmethod(combat_stats.mitigate)

    def _effective_armor(self, player: Player, now: float) -> float:
        return player.stats.get("armor", 0)

    def _check_end_states_locked(self) -> None:
        active = [p for p in self.players.values() if self._is_present_locked(p)]
        if active and all(p.dead for p in active):
            self.match_state = "defeat"
            for player in active:
                player.end_match_vote = False  # A raid can retry without returning to the lobby.
            self._end_wave_event_locked()
            self.wave["state"] = "failed"
            self.match_stats = self._compute_match_stats_locked()
        if self.match_state in {"defeat", "victory"} and not any(not p.is_bot for p in active):
            self._restart_to_lobby_locked(keep_connected_spectators=False)

    def _check_abandoned_match_locked(self, now: float) -> bool:
        if self.match_state != "running":
            self.no_active_players_since = None
            return False
        if self.no_active_players_since is None:
            return False
        if now - self.no_active_players_since >= RECONNECT_SECONDS:
            self._restart_to_lobby_locked(keep_connected_spectators=False)
        # No combat, AI or wave transitions while the last player is away.
        return True

    def _compute_match_stats_locked(self) -> dict[str, dict[str, Any]]:
        stats: dict[str, dict[str, Any]] = {}
        for pid, p in self.players.items():
            stats[pid] = {
                "name": p.name,
                "classId": p.class_id,
                "spectator": p.spectator or p.disconnected_at is not None,
                "level": p.level,
                "damageDealt": round(p.damage_dealt, 1),
                "healingDone": round(p.healing_done, 1),
                "healingReceived": round(p.healing_received, 1),
                "damageTaken": round(p.damage_taken, 1),
                "kills": p.kills,
                "deaths": p.deaths,
                "biggestHit": round(p.biggest_hit, 1),
            }
        return stats

    async def snapshot(self, player_id: str | None = None, include_static: bool = True) -> dict[str, Any]:
        async with self._lock:
            events = combat_events(self.events, player_id, 20)
            return self._snapshot_locked(player_id, events, include_static)

    def _snapshot_locked(self, player_id: str | None = None, events: list[dict[str, Any]] | None = None, include_static: bool = True) -> dict[str, Any]:
        snapshot = dict(self._broadcast_locked(), you=player_id, events=events or [])
        return self._personalize_locked(snapshot, player_id, include_static)

    def _broadcast_locked(self) -> dict[str, Any]:
        now = time.monotonic()
        wave = dict(self.wave, aliveEnemies=len(self.enemies), nextWaveIn=None)
        if self.pickups.drops:
            wave["pickups"] = self.pickups.snapshot(now)
        if wave.get("nextWaveAt") is not None:
            wave["nextWaveIn"] = max(0, round(wave["nextWaveAt"] - now, 1))
        clock = now if self.no_active_players_since is None else self.no_active_players_since
        if self.wave_event and wave["state"] == "active":
            wave["event"] = self.wave_event.snapshot(clock)
        if self.survival and wave["state"] == "active":
            wave.update(survivalRemaining=self.survival.remaining(clock), survivalDuration=SURVIVAL_SECONDS,
                        reinforcementInterval=REINFORCEMENT_INTERVAL, reinforcementsIn=self.survival.next_in(clock))
        return {
            "type": "state_snapshot",
            "matchState": self.match_state,
            "countdown": max(0, round((self.countdown_until or now) - now, 1)) if self.countdown_until else None,
            "players": {pid: self._player_dict(p, now) for pid, p in self.players.items()},
            "enemies": {eid: self._enemy_dict(e) for eid, e in self.enemies.items()},
            "wave": wave,
            "mapRevision": self._map_revision,
            "groundEffects": self._ground_effects_dict(now),
            "matchStats": self._compute_match_stats_locked() if self.match_state == "running" else self.match_stats,
        }

    def _personalize_locked(self, snapshot: dict, player_id: str | None, include_static: bool) -> dict:
        if self.match_state == "running":
            snapshot["endMatchVote"] = end_match.snapshot(self.players, player_id)
        if self.match_state == "running" and self.wave["state"] == "break":
            votes, required = self._break_votes_locked()
            viewer = self.players.get(player_id)
            snapshot["wave"] = dict(snapshot["wave"], voteCount=votes, readyCount=required,
                                    canSkip=bool(viewer and self._is_present_locked(viewer)))
        if include_static:
            floor = self.wave_event.floor if self.wave_event else None
            snapshot["mapObjects"] = floor.props if floor and floor.props else self.map_objects
            snapshot["enemyVision"] = self.constants["enemyVision"]
            snapshot["arenaRadius"] = self.constants["arenaRadius"]
            snapshot["abilities"] = self.abilities
            snapshot["classes"] = self.classes
            snapshot["upgrades"] = self.upgrades
        if player_id and player_id in self.players:
            viewer = self.players[player_id]
            if (self.wave_event and not viewer.dead and not viewer.spectator
                    and self.wave_event.touches(viewer, snapshot["wave"]["event"]["elapsed"])):
                snapshot["wave"] = dict(snapshot["wave"], terrainContact=True)
            if viewer.dead and not viewer.spectator and viewer.death_recap.frozen:
                snapshot["deathRecap"] = viewer.death_recap.frozen
            snapshot["reconnectToken"] = self.players[player_id].reconnect_token
            snapshot["legacy"] = self.players[player_id].legacy.snapshot(self.match_state == "lobby")
            if self.match_state == "lobby" and self.players[player_id].spectator:
                snapshot["legacy"]["partySeats"] = self._open_seats_locked()
        return snapshot

    def _ground_effects_dict(self, now: float) -> list[dict[str, Any]]:
        return [
            {**{k: v for k, v in effect.items() if not k.startswith("_")},
             "remaining": max(0, round(effect.get("expiresAt", now) - now, 3))}
            for effect in self.ground_effects
            if now < effect.get("expiresAt", now)
        ]

    def _player_dict(self, p: Player, now: float) -> dict[str, Any]:
        known, slots = tactics.action_bar(p, self.form_skills)
        stats = p.stats
        if stats and (armor := self._effective_armor(p, now)) != stats.get("armor"):
            stats = dict(stats, armor=armor)
        position = {"x": round(p.x, 2), "z": round(p.z, 2)}
        if p.on_rock and not isinstance(p.charge, HeroicLeap):
            position["y"] = round(motion.rock_height(p), 2)
        return {
            "id": p.id, "name": p.name, "classId": p.class_id, "ready": p.ready, "isBot": p.is_bot,
            "armorSet": p.legacy.journal.armor_for(p.class_id),
            **({"combatRole": p.combat_role} if p.class_id in combat_stats.SHIELD_CLASSES else {}),
            **({"botRole": p.bot_role} if p.is_bot else {}),
            **({"randomClass": True} if p.random_class else {}),
            "nextWaveReady": p.next_wave_ready,
            **({"rejoinId": p.rejoin_ticket.split(".")[0]} if p.disconnected_at is not None and p.rejoin_ticket else {}),
            "hp": round(p.hp, 1), "maxHealth": round(p.stats.get("maxHealth", 1), 1),
            "resource": round(p.resource, 1), "maxResource": round(p.stats.get("maxResource", 100), 1),
            **p.bond.snapshot(), **tactics.summons(p, now),
            "resourceType": self.classes.get(p.class_id or "", {}).get("resourceType"),
            "level": p.level, "xp": p.xp, "xpToNextLevel": self._level_xp(p.level), "dead": p.dead, "targetId": p.target_id,
            "allyTargetId": p.ally_target_id, "position": position, "facing": round(p.facing, 2),
            "charging": isinstance(p.charge, Charge),
            **({"leapTime": round(p.charge.elapsed, 3)} if isinstance(p.charge, HeroicLeap) else {}),
            "damageDealt": round(p.damage_dealt, 1),
            "waveDamage": round(p.wave_damage, 1),
            **({"waveBuffs": wave_pickups.buffs(p, now)} if p.wave_buffs else {}),
            **motion.flight(p, now),
            **({"aiming": True} if p.look is not None else {}),
            "abilities": known, "abilitySlots": slots, "cooldowns": {ability: max(0, round(ends_at - now, 1)) for ability, ends_at in p.cooldowns.items()},
            "globalCooldown": max(0, math.ceil((p.global_cooldown_until - now) * 10) / 10),
            "autoAttack": self._auto_attack_dict(p, now),
            "pendingUpgradeCount": p.pending_upgrade_count, "pendingUpgrades": p.pending_upgrades, "stats": stats, "baseStats": p.base_stats,
            **tactics.shield_snapshot(p, now),
            **tactics.execute_snapshot(self, p, now, pvp=False),
            "casting": self._casting_dict(p.casting, now),
            "stealthed": self._is_stealthed_locked(p, now),
            **({"stunned": now < p.stun_until, "stunRemaining": round(max(0, p.stun_until - now), 3),
                "feared": now < p.fear_until, "slowed": now < p.slow_until} if self.duel else {}),
            "stealthRemaining": max(0, round(p.stealth_until - now, 1)),
            "iceBlocked": bool(tactics.active(p, tactics.ICE_BLOCK, now)) if self.duel else self._is_ice_blocked_locked(p, now),
            "sprinting": any(buff.get("abilityId") == "rogue_sprint" and now < buff.get("endAt", 0) for buff in p.stat_buffs),
            "activeBuffs": [
                {"abilityId": buff.get("abilityId"), "remaining": max(0, round(buff.get("endAt", now) - now, 1))}
                for buff in {b["abilityId"]: b for b in p.stat_buffs if b.get("abilityId")}.values()
                if now < buff.get("endAt", 0)
            ],
            "activeEffects": self._active_effects_dict(p, now) + p.bond.buffs(p.id),
            "form": p.shapeshift_form,
            "formSkillReplaces": tactics.replaced_skill(p),
            "lobbyUpgradePoints": p.lobby_upgrade_points,
            "lobbyUpgrades": p.lobby_upgrades,
            "relic": p.legacy.run.equipped["color"] if p.legacy.run.equipped else None,
            "spectator": p.spectator or p.disconnected_at is not None,
        }

    _auto_attack_dict = staticmethod(swing_state)

    @staticmethod
    def _casting_dict(casting: dict[str, Any] | None, now: float) -> dict[str, Any] | None:
        if not casting:
            return None
        duration = max(0.01, float(casting.get("duration", 0.01)))
        remaining = max(0, float(casting["endAt"]) - now)
        return {
            "abilityId": casting.get("abilityId"),
            **({"name": casting["name"], "hint": casting["hint"]} if "hint" in casting else {}),
            "targetId": casting.get("targetId"),
            "duration": duration,
            "remaining": remaining,
            "progress": max(0, min(1, 1 - remaining / duration)),
        }

    def _enemy_dict(self, e: Enemy) -> dict[str, Any]:
        now = time.monotonic()
        if self.duel and isinstance(e, Player):
            return dict(self._player_dict(e, now), type=e.type, combatRole=e.combat_role, armorSet=e.armor_set,
                        boss=False, phase=1, elite=False, alerted=True, threat={}, burning=bool(e.dots))
        return {
            "id": e.id, "type": e.type, "name": e.name, "hp": round(e.hp, 1), "maxHealth": round(e.max_health, 1),
            "targetId": e.target_id, "position": {"x": round(e.x, 2), "z": round(e.z, 2)}, "threat": e.threat,
            "boss": e.boss, "phase": e.phase, "elite": e.elite,
            **(e.signature.snapshot(now) if e.signature else {}),
            **({"linkedTo": e.linked_to} if e.linked_to else {}),
            **({"hitRadius": e.hit_radius, "modelSize": e.model_size} if e.hit_radius else {}),
            "alerted": e.alerted,
            "facing": round(e.facing, 4),
            "slowed": now < e.slow_until,
            "feared": now < e.fear_until,
            "stunRemaining": round(max(0, e.stun_until - now), 3),
            "burning": bool(e.dots),
            "activeEffects": self._active_effects_dict(e, now),
            "casting": self._casting_dict(e.casting, now),
        }

    async def debug_action(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        async with self._lock:
            if action == "spawn_pickup" and self.wave_telegraphs and payload.get("kind") in wave_pickups.DURATIONS:
                key = self.pickups.spawn(payload["kind"], payload["x"], payload["z"], time.monotonic())
                return {"ok": True, "pickupId": key}
            if action == "spawn_enemy":
                enemy = self.spawn_enemy_locked(payload.get("type", "goblin"), payload.get("position"))
                return {"ok": True, "enemyId": enemy.id}
            if action == "set_enemy_hp" and self.wave_telegraphs and not self.duel:
                enemy = self.enemies[payload["enemyId"]]
                enemy.hp = min(enemy.max_health, max(1., float(payload["hp"])))
            elif action == "set_player_hp":
                p = self.players[payload["playerId"]]
                p.hp = max(0, float(payload["hp"]))
                if p.dead and p.hp > 0:
                    p.death_recap.clear()
                p.dead = p.hp <= 0
            elif action == "set_player_resource":
                p = self.players[payload["playerId"]]
                p.resource = max(0, min(float(payload["resource"]), p.stats.get("maxResource", 100)))
            elif action == "give_xp":
                self._give_xp_locked(self.players[payload["playerId"]], int(payload["amount"]))
            elif action == "force_wave_start":
                for p in self.players.values():
                    wave_bosses.stop_toss(self, p)
                self.enemies.clear()
                self.ground_effects.clear()
                self._start_wave_locked(max(1, int(payload.get("waveNumber", 1))))
            elif action == "force_wave_complete":
                self._end_duel_locked()
                self.enemies.clear()
                self.wave["aliveEnemies"] = 0
                if self.survival or self.wave_event:
                    self._clear_wave_locked(time.monotonic())
                for p in self.players.values():
                    if p.dead:
                        p.dead = False
                        p.death_recap.clear()
                        p.hp = p.stats.get("maxHealth", 100) * 0.6
            elif action == "kill_enemy":
                self._kill_enemy_locked(payload["enemyId"])
            elif action == "kill_player":
                p = self.players[payload["playerId"]]
                p.hp = 0
                p.dead = True
                p.charge = None
                self._check_end_states_locked()
            elif action == "set_ally_target":
                self.players[payload["playerId"]].ally_target_id = payload["targetId"]
            elif action == "set_enemy_target":
                self.players[payload["playerId"]].target_id = payload["targetId"]
            elif action == "reset_match":
                self._end_duel_locked()
                self.pickups.reset(self)
                self.survival = None
                self._end_wave_event_locked()
                self.players.clear(); self.enemies.clear(); self.ground_effects.clear(); self.match_state = "lobby"; self.wave = {"number": 0, "state": "lobby", "aliveEnemies": 0}; self.countdown_until = None
                self.no_active_players_since = None
            elif action == "add_bot":
                player = self.add_player_locked(bot=True)
                class_id = payload.get("classId", "warrior")
                if class_id in self.classes:
                    combat_stats.equip(player, class_id, payload.get("combatRole"))
                    player.ready = True
                    data = self.classes[class_id]
                    player.base_stats = combat_stats.equipped_stats(player, data)
                    player.stats = dict(player.base_stats)
                    player.lobby_upgrade_points = 0
                    player.lobby_upgrades = []
                return {"ok": True, "playerId": player.id}
            elif action == "cast_ability":
                player = self.players.get(payload["playerId"])
                if player:
                    self._cast_ability_locked(player, int(payload.get("slot", 1)))
                return {"ok": True}
            elif action == "choose_upgrade":
                player = self.players.get(payload["playerId"])
                if player:
                    self._choose_upgrade_locked(player, str(payload.get("upgradeId", "")))
                return {"ok": True}
            return {"ok": True}

    def _emit_locked(self, event: dict[str, Any]) -> None:
        self._event_seq += 1
        self.events.append({"id": self._event_seq, **event})
        self.events = self.events[-50:]


game = Game(profiles)
