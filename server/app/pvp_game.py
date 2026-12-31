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

from . import battleground, bot_roles, bots, emberfall, end_match, suncrest
from . import pvp_moonwake as moonwake
from .casting import stop_cast, swing_state
from . import dark_classes as dark, tactics
from .charge import Charge, HeroicLeap
from .food import collect_roll, conjure_rolls, tick_roll
from .inputs import PVP_ACTION_SLOTS, combat_events, ground_coordinates, input_direction, is_moving, movement_keys
from . import motion
from .legacy import PROFILE_ACTIONS, Legacy, ProfileStore, profiles
from .reconnect import RECONNECT_SECONDS, empty_since, new_ticket, returning_player


DATA_DIR = Path(__file__).parent / "game_data"
MAX_TEAM_SIZE = 3
BUILD_POINTS = 10
MAX_PVP_SPELLS = 6
PREPARATION_SECONDS = 8.0
PREPARATION_RAGE = 25  # One Shield Wall. The unused reserve expires at gate lift.
FFA_RADIUS = 21.0
ARENA_POOLS = {"battleground": ("emberfall", "suncrest"),
               "teams": ("blade_ridge", "skyreach", "duskveil", "moonwake"),
               "ffa": ("tidevault", "skyreach", "duskveil", "moonwake")}
ROUND_ARENAS = {"skyreach": "Skyreach Highlands", "tidevault": "Tidevault", "duskveil": "Duskveil Abbey",
                "moonwake": "Moonwake Temple"}
# Each (x, z, radius) is shared by movement, ability rays, bots and the client.
ARENA_COVER = {
    "emberfall": (),
    "suncrest": (),
    "moonwake": moonwake.COVER,
    "blade_ridge": ((-8.0, 0.0, 1.4), (8.0, 0.0, 1.4)),
    "skyreach": tuple((x, z, 1.4) for x in (-7.0, 7.0) for z in (-7.0, 7.0)),
    "tidevault": tuple(
        (10 * math.cos((i + 0.5) * math.tau / 6), 10 * math.sin((i + 0.5) * math.tau / 6), 1.4)
        for i in range(6)
    ),
    "duskveil": ((0.0, 0.0, 3.1), *((x, z, 1.25) for x in (-10.5, 10.5) for z in (-5.75, 5.75))),
}
RAMP_RUN = 6.0
RAMP_OUTER_Z = 4.0 + RAMP_RUN
PVP_ARENA_HALF_WIDTH = 29.0
PVP_ARENA_HALF_DEPTH = 17.0
PVP_ARENA_BOUNDARY_SEGMENTS = 40
PVP_ARENA_NOTCH_SCALE = 0.98


def load_json(name: str) -> Any:
    return json.loads((DATA_DIR / name).read_text())


def _crosses_slab(*axes: tuple[float, float, float, float]) -> bool:
    """Clip the entire segment to the slab along each axis, including its edges."""
    near, far = 0.0, 1.0
    for start, end, low, high in axes:
        if start == end:
            if not low <= start <= high:
                return False
            continue
        t1, t2 = (low - start) / (end - start), (high - start) / (end - start)
        near, far = max(near, min(t1, t2)), min(far, max(t1, t2))
        if near > far:
            return False
    return True


def _bridge_blocks(a, b) -> bool:
    # Aim at torso height. A ray along the deck or up a ramp clears the floor.
    ay, by = a.y + 1.15, b.y + 1.15
    if min(ay, by) > 5 or min(a.z, b.z) > RAMP_OUTER_Z or max(a.z, b.z) < -RAMP_OUTER_Z:
        return False
    if max(ay, by) >= 4.25 and _crosses_slab(
        (a.x, b.x, -18, 18), (a.z, b.z, -4, 4), (ay, by, 4.25, 5)
    ):
        return True
    # In ramp-local coordinates the sloped surface is a flat slab. The
    # rendered 45 cm thickness is measured perpendicular to that surface.
    slope = 5 / RAMP_RUN
    depth = .45 * math.hypot(1, slope)
    for sign in (-1, 1):
        az, bz = sign * a.z, sign * b.z
        if max(az, bz) < 4:
            continue
        heights = (ay - (RAMP_OUTER_Z - az) * slope, by - (RAMP_OUTER_Z - bz) * slope, -depth, 0)
        for x in (-7, 7):
            if _crosses_slab((a.x, b.x, x - 2.3, x + 2.3), (az, bz, 4, RAMP_OUTER_Z), heights):
                return True
    return False


PVP_ATTRIBUTES: dict[str, dict[str, Any]] = {
    "max_health": {"name": "Max Health", "stat": "maxHealth", "mode": "mult", "value": 1.08},
    "max_resource": {"name": "Max Resource", "stat": "maxResource", "mode": "mult", "value": 1.08},
    "attack_power": {"name": "Attack Power", "stat": "attackPower", "mode": "mult", "value": 1.08},
    "spell_power": {"name": "Spell Power", "stat": "spellPower", "mode": "mult", "value": 1.08},
    "armor": {"name": "Armor", "stat": "armor", "mode": "mult", "value": 1.10},
    "resistance": {"name": "Magic Resistance", "stat": "resistance", "mode": "mult", "value": 1.10},
    "crit": {"name": "Critical Strike", "stat": "critChance", "mode": "add", "value": 0.02},
    "resource_regen": {"name": "Resource Regeneration", "stat": "resourceRegen", "mode": "mult", "value": 1.12},
    "resource_cost": {"name": "Resource Efficiency", "stat": "resourceCostMultiplier", "mode": "mult", "value": 0.96},
    "cooldown": {"name": "Cooldown Reduction", "stat": "cooldownReduction", "mode": "add", "value": 0.025},
    "cast_speed": {"name": "Cast Speed", "stat": "castSpeed", "mode": "mult", "value": 1.035},
}

# Six spells in hotkey order plus four attributes. Recommendations always use
# the same ten-point budget as manual builds and can be edited afterwards.
PVP_KITS = {
    "deathknight": ("rune_strike death_grip blood_presence plague_presence frost_presence howling_blast", "attack_power armor max_health resistance"),
    "warlock": ("shadow_bolt corruption fear summon_imp immolate soul_harvest", "spell_power cast_speed max_health resource_regen"),
    "warrior": ("strike charge concussive_slam thunder_clap shield_wall execute", "attack_power armor max_health resistance"),
    "hunter": ("quick_shot power_shot explosive_shot snare_trap disengage arrow_barrage", "attack_power max_health crit resource_regen"),
    "priest": ("smite shadow_word_pain heal renew barrier holy_nova", "spell_power max_resource armor max_health"),
    "mage": ("fireball frostbolt frost_nova blink meteor ice_block", "spell_power cast_speed max_health resource_regen"),
    "rogue": ("backstep kidney_shot poisoned_blades eviscerate vanish sprint", "attack_power max_health crit resource_regen"),
    "druid": ("moonfire rejuvenation starfall cat_form rake wild_growth", "spell_power max_health attack_power resource_regen"),
    "shaman": ("lightning_bolt frost_shock riptide searing_totem healing_stream_totem thunderstorm", "spell_power armor resource_regen max_health"),
    "paladin": ("judgement hammer_of_justice flash_of_light divine_storm divine_shield consecration", "attack_power spell_power armor max_health"),
}


@dataclass
class PvPPlayer:
    id: str
    name: str
    reconnect_token: str = field(default_factory=secrets.token_urlsafe)
    rejoin_ticket: str | None = None
    team: str | None = None
    class_id: str | None = None
    ready: bool = False
    end_match_vote: bool = False
    spectator: bool = False
    disconnected_at: float | None = None
    build: list[str] = field(default_factory=list)
    stats: dict[str, float] = field(default_factory=dict)
    abilities: list[str] = field(default_factory=list)
    ability_slots: dict[str, int] = field(default_factory=dict)
    x: float = 0
    y: float = 0
    z: float = 0
    vx: float = 0
    vy: float = 0
    vz: float = 0
    facing: float = 0
    hp: float = 1
    resource: float = 0
    preparation_rage: float = 0
    dead: bool = False
    input: dict[str, bool] = field(default_factory=dict)
    direction: tuple[float, float] | None = None
    target_id: str | None = None
    ally_target_id: str | None = None
    cooldowns: dict[str, float] = field(default_factory=dict)
    global_cooldown_until: float = 0
    last_cast_error: float = 0
    auto_attack_at: float = 0
    casting: dict[str, Any] | None = None
    shield: float = 0
    shield_until: float = 0
    shield_ability: str | None = None
    fear_until: float = 0
    fear_angle: float = 0
    stun_until: float = 0
    slow_until: float = 0
    slow_percent: float = 0
    slow_expirations: dict[float, float] = field(default_factory=dict)
    dots: list[dict[str, Any]] = field(default_factory=list)
    hots: list[dict[str, Any]] = field(default_factory=list)
    stat_buffs: list[dict[str, Any]] = field(default_factory=list)
    active_effects: list[dict[str, Any]] = field(default_factory=list)
    stealth_until: float = 0
    shapeshift_form: str | None = None
    damage_dealt: float = 0
    healing_done: float = 0
    damage_taken: float = 0
    kills: int = 0
    honorable_kills: int = 0
    honor: int = 0
    flag_captures: int = 0
    flag_returns: int = 0
    kill_streak: int = 0
    deaths: int = 0
    revives: int = 0
    biggest_hit: float = 0
    legacy: Legacy = field(default_factory=Legacy)
    surrendered: bool = False
    is_bot: bool = False
    bot_role: str = bot_roles.BALANCED
    random_class: bool = False
    think_at: float = 0
    cover: bots.CoverPlan = field(default_factory=bots.CoverPlan)
    jump_until: float = 0
    jump: motion.Jump | None = None
    look: float | None = None
    mount_health: float = 0
    battle: tactics.Battle = field(default_factory=tactics.Battle)
    bond: dark.Bond = field(default_factory=dark.Bond)
    charge: Charge | HeroicLeap | None = None

    @property
    def mounted(self) -> bool:
        return self.mount_health > 0

    @property
    def move_speed(self) -> float:
        return self.stats.get("moveSpeed", 5) * (2 if self.mounted else 1)

    @property
    def wins(self) -> int:
        return self.legacy.journal.pvp_wins


class PvPGame:
    """Team skirmishes and free-for-all share targeting, builds and combat."""

    @property
    def abilities(self):
        return self._battleground_spells if self.mode == "battleground" else self._arena_spells

    def __init__(self, store: ProfileStore | None = None) -> None:
        self.mode = "teams"
        self.classes = load_json("classes.json")
        self._arena_spells = load_json("abilities.json")
        # Local copies feed both combat and the client tooltips. Co-op keeps
        # its own unmodified data, including level growth and healing.
        balance = load_json("pvp_balance.json")
        self.damage_multiplier = balance["damageMultiplier"]
        for hero in self.classes.values():
            hero["arenaDamageMultiplier"] = self.damage_multiplier
        for hero, factors in balance["classDamage"].items():
            self.classes[hero]["damageMultipliers"] = factors
        for spell in balance["excludedAbilities"]:
            del self.abilities[spell]
        self.form_skills = tactics.form_skills(self.abilities)
        for hero, stats in balance["baseStats"].items():
            self.classes[hero]["baseStats"].update(stats)
            if "maxResource" in stats and self.classes[hero]["startingResource"] > 0:
                self.classes[hero]["startingResource"] = stats["maxResource"]
        for spell, overrides in balance["effects"].items():
            for effect in self.abilities[spell]["effects"]:
                effect.update(overrides.get(effect["type"], {}))
        for spell, description in balance["descriptions"].items():
            self.abilities[spell]["description"] = description
        self._battleground_spells = battleground.spell_book(self._arena_spells)
        self.constants = load_json("constants.json")
        self.players: dict[str, PvPPlayer] = {}
        self.profiles = store or ProfileStore()
        self.profiles.rosters.append(self.players)
        self.match_state = "lobby"
        self.countdown_until: float | None = None
        self.gates_open_at: float | None = None
        self.winner: str | None = None
        self.bg: battleground.Battleground | None = None
        self.arena_choice = "random"
        self.selected_arena = "blade_ridge"
        self.round_number = 0
        self.first_blood = False
        self.rematch_votes: set[str] = set()
        self.events: list[dict[str, Any]] = []
        self.ground_effects: list[dict[str, Any]] = []
        self._event_seq = 0
        self._player_seq = 0
        self._effect_seq = 0
        self._last_tick = time.monotonic()
        self._lock = asyncio.Lock()

    def _reset_locked(self) -> None:
        self.players.clear()
        self.mode = "teams"
        self.arena_choice = "random"
        self.selected_arena = "blade_ridge"
        self.round_number = 0
        self._restart_lobby_locked()

    async def reset(self) -> None:
        async with self._lock:
            self._reset_locked()

    def add_player_locked(self, reconnect_token: str | None = None) -> PvPPlayer:
        self._check_abandoned_match_locked(time.monotonic())
        if reconnect_token:
            existing = returning_player(self.players.values(), reconnect_token, self.match_state == "running")
            if existing:
                existing.disconnected_at = None
                return existing
        self._player_seq += 1
        player = PvPPlayer(id=f"pvp_player_{self._player_seq}", name=f"Gladiator {self._player_seq}")
        if self.match_state != "lobby":
            player.spectator = True
        self.players[player.id] = player
        return player

    async def add_player(self, reconnect_token: str | None = None) -> PvPPlayer:
        async with self._lock:
            return self.add_player_locked(reconnect_token)

    async def remove_player(self, player_id: str) -> None:
        async with self._lock:
            player = self.players.get(player_id)
            if not player:
                return
            if self.match_state == "lobby" or player.spectator:
                if player.legacy.error:
                    self.profiles.save(player)
                self.players.pop(player_id, None)
                if self.match_state == "lobby" and not any(not p.is_bot for p in self.players.values()):
                    self._reset_locked()
                if self.match_state == "lobby":
                    self._update_countdown_locked()
            else:
                player.charge = None
                player.disconnected_at = time.monotonic()
                if self.bg and self.match_state == "running":
                    player.mount_health = 0
                    self.bg.drop(self, player, player.disconnected_at)
                player.input = {}
                player.direction = None
                stop_cast(player, player.disconnected_at)
                self.rematch_votes.discard(player_id)
                player.end_match_vote = False
                if self.match_state == "running" and end_match.unanimous(self.players):
                    self._restart_lobby_locked()

    def _join_ffa_locked(self, player: PvPPlayer) -> None:
        # A unique side per fighter reuses the established friendly-fire,
        # healing, targeting and victory rules, including for area effects.
        if sum(bool(p.team) and not p.is_bot for p in self.players.values()) < 2 * MAX_TEAM_SIZE:
            player.team = player.id

    def _select_mode_locked(self, player: PvPPlayer, mode: str) -> None:
        if not isinstance(mode, str) or mode not in ARENA_POOLS or mode == self.mode:
            return
        if any(p.ready and not p.is_bot for p in self.players.values()):
            return
        self.mode = mode
        self._choose_arena_locked(self.arena_choice if self.arena_choice in ARENA_POOLS[mode] else "random")
        for bot_id in [pid for pid, candidate in self.players.items() if candidate.is_bot]:
            self.players.pop(bot_id)
        for p in self.players.values():
            p.team = None
            self._preview_stats_locked(p)
        if mode == "ffa":
            self._join_ffa_locked(player)
        self._update_countdown_locked()

    def _choose_arena_locked(self, choice: str) -> None:
        if choice not in ("random", *ARENA_POOLS[self.mode]):
            return
        if any(p.ready and not p.is_bot for p in self.players.values()):
            return
        # selected_arena is also the socket's geometry revision. Keep a concrete
        # preview in the lobby and roll once on the server at each match start.
        if self.mode == "battleground" and choice == "random":
            choice = "emberfall"
        if choice == "suncrest" and any(self._roster_size(side) > 15 for side in battleground.TEAMS):
            return
        self.arena_choice = choice
        self.selected_arena = ARENA_POOLS[self.mode][0] if choice == "random" else choice
        for p in self.players.values():
            self._preview_stats_locked(p)

    def _roster_size(self, side):
        return sum(p.team == side and not p.spectator for p in self.players.values())

    def _select_team_locked(self, player, team):
        if team not in battleground.TEAMS:
            return
        if player.team != team:
            if self._team_count_locked(team) >= self.max_team_size:
                return
            if self.selected_arena == "suncrest" and self._roster_size(team) >= self.max_team_size:
                # Preserve a full match when switching sides. Prefer replacing
                # a random generalist over a deliberately chosen specialist.
                bot = min((p for p in self.players.values() if p.team == team and p.is_bot),
                          key=lambda p: (not p.random_class, p.bot_role != bot_roles.BALANCED), default=None)
                if bot is None:
                    return
                if player.team:
                    bot.team = player.team
                else:
                    self.players.pop(bot.id)
            player.team = team
        player.ready = False
        self._update_countdown_locked()

    @property
    def circular_arena(self) -> bool:
        return self.selected_arena in ROUND_ARENAS

    @property
    def max_team_size(self) -> int:
        if self.selected_arena == "suncrest":
            return 15
        # Custom Emberfall games can accommodate all connected humans on either side.
        if self.mode == "battleground":
            return max(10, sum(not p.is_bot for p in self.players.values()))
        return MAX_TEAM_SIZE

    @property
    def pillars(self) -> tuple[tuple[float, float, float], ...]:
        return ARENA_COVER[self.selected_arena]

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
            elif typ in PROFILE_ACTIONS and player.disconnected_at is None:
                if self.profiles.handle(player, msg, self.classes, f"Gladiator {player.id.split('_')[-1]}",
                                        in_lobby=self.match_state == "lobby"):
                    if typ == "logout_profile":
                        player.build.clear()
                        player.abilities.clear()
                        player.ability_slots.clear()
                        self._preview_stats_locked(player)
                    player.ready = False
                    self._update_countdown_locked()
            elif typ == "select_mode" and self.match_state == "lobby":
                self._select_mode_locked(player, msg.get("mode"))
            elif typ == "select_arena" and self.match_state == "lobby":
                self._choose_arena_locked(msg.get("arena"))
            elif typ == "join_ffa" and self.match_state == "lobby" and self.mode == "ffa":
                self._join_ffa_locked(player)
                self._update_countdown_locked()
            elif typ == "sit_out" and self.match_state == "lobby":
                player.team = None
                player.ready = False
                self._update_countdown_locked()
            elif typ == "select_team" and self.match_state == "lobby" and self.mode != "ffa":
                self._select_team_locked(player, msg.get("team"))
            elif typ == "select_class" and self.match_state == "lobby" and not player.spectator:
                class_id = msg.get("classId")
                if isinstance(class_id, str) and class_id in self.classes and class_id != player.class_id:
                    player.class_id = class_id
                    player.build.clear()
                    player.abilities.clear()
                    player.ability_slots.clear()
                    player.ready = False
                    self._preview_stats_locked(player)
                    self._update_countdown_locked()
            elif typ == "toggle_build" and self.match_state == "lobby" and not player.spectator:
                self._toggle_build_locked(player, str(msg.get("choice", "")))
            elif typ == "load_build" and self.match_state == "lobby" and not player.spectator:
                self._load_build_locked(player, msg)
            elif typ == "refund_stat" and self.match_state == "lobby":
                choice = str(msg.get("choice", ""))
                if choice.startswith("stat:") and choice in player.build:
                    player.build.remove(choice)
                    player.ready = False
                    self._preview_stats_locked(player)
                    self._update_countdown_locked()
            elif typ in ("reset_build", "quick_build") and self.match_state == "lobby":
                player.build.clear()
                player.abilities.clear()
                player.ability_slots.clear()
                if typ == "quick_build" and player.class_id:
                    self._equip_kit_locked(player)
                player.ready = False
                self._preview_stats_locked(player)
                self._update_countdown_locked()
            elif typ == "ready" and self.match_state == "lobby" and not player.spectator:
                player.ready = bool(msg.get("ready")) and self._valid_build_locked(player)
                self._update_countdown_locked()
            elif typ == "quick_fill" and self.match_state == "lobby" and self.mode == "battleground":
                self._quick_fill_locked(player, msg.get("size"))
            elif typ == "add_training_bot" and self.match_state == "lobby" and not player.spectator:
                class_id = msg.get("classId", "warrior")
                role = msg.get("botRole", bot_roles.BALANCED)
                if not bot_roles.allowed(self.classes, class_id, role):
                    return
                if self.mode == "ffa":
                    self._join_ffa_locked(player)
                elif not player.team:
                    seats = self._roster_size if self.selected_arena == "suncrest" else self._team_count_locked
                    player.team = next((t for t in battleground.TEAMS if seats(t) < self.max_team_size), None)
                if not player.team:
                    return
                opposing = "red" if player.team == "blue" else "blue"
                team = player.team if msg.get("side") == "ally" else opposing
                if self.selected_arena == "suncrest" and self._roster_size(team) >= self.max_team_size:
                    return
                name = "Training Bot" if "classId" not in msg else None
                self._add_bot_locked(team, class_id, name, True, role)
            elif (typ == "set_bot_role" and self.match_state == "lobby" and not player.spectator
                  and not player.is_bot and player.disconnected_at is None):
                bot_roles.change(self, msg)
            elif typ == "remove_training_bot" and self.match_state == "lobby" and not player.spectator:
                for bot in list(self.players.values()):
                    if bot.is_bot and ("botId" not in msg or msg["botId"] == bot.id):
                        self.players.pop(bot.id)
                self._update_countdown_locked()
            elif typ == "toggle_mount" and self.bg and self.match_state == "running":
                self.bg.toggle_mount(self, player, time.monotonic())
            elif typ == "interact_flag" and self.bg and self.match_state == "running":
                self.bg.interact(self, player, msg.get("team"), time.monotonic())
            elif typ == "cancel_buff" and self.match_state == "running":
                key, now = msg.get("abilityId"), time.monotonic()
                flag = self.bg.carried(player) if self.bg else None
                if flag and flag.buff == key:
                    self.bg.drop(self, player, now)
                else:
                    tactics.cancel_buff(self, player, key, now, True)
            elif typ == "input" and self.match_state == "running" and not player.dead and not player.spectator:
                now = time.monotonic()
                if self.gates_open_at and now < self.gates_open_at:
                    return
                player.input = movement_keys(msg.get("movement"))
                player.direction = input_direction(msg.get("direction")) if is_moving(player.input) else None
                player.look = motion.aim(player, msg, now)
                if is_moving(player.input) and not tactics.frozen(player, now):
                    self._interrupt_movement_locked(player)
            elif typ == "jump" and self.match_state == "running" and not player.dead and not player.spectator:
                now = time.monotonic()
                if (not player.charge and now >= max(player.jump_until, player.stun_until, player.fear_until, self.gates_open_at or 0)
                        and not tactics.frozen(player, now) and not (self.selected_arena == "suncrest" and player.y < -.8)):
                    self._interrupt_movement_locked(player)
                    motion.begin(player, now, player.y)
            elif typ == "clear_target" and self.match_state == "running":
                player.target_id = player.ally_target_id = None
            elif typ == "select_target" and self.match_state == "running":
                self._select_target_locked(player, str(msg.get("targetId", "")))
            elif typ == "cycle_target" and self.match_state == "running":
                self._cycle_target_locked(player, bool(msg.get("ally")))
            elif typ == "cast_ability" and self.match_state == "running" and type(msg.get("abilitySlot", 1)) is int:
                if not player.dead and not player.spectator:
                    motion.aim(player, msg, time.monotonic())
                ground = msg.get("groundPosition")
                if ground is None or isinstance(ground, dict):
                    self._cast_locked(player, msg.get("abilitySlot", 1), ground)
            elif typ == "set_ability_slot" and self.match_state in ("lobby", "running") and not player.spectator and type(msg.get("slot")) is int:
                self._set_ability_slot_locked(player, msg.get("abilityId"), int(msg.get("slot", 1)))
            elif typ == "vote_end_match" and self.match_state == "running":
                if end_match.vote(self.players, player, msg.get("vote")):
                    self._restart_lobby_locked()
            elif typ == "surrender" and self.match_state == "running" and not player.spectator and (not player.dead or self.bg):
                player.surrendered = True
                self._eliminate_locked(player)
                self._check_winner_locked()
            elif typ == "rematch" and self.match_state == "victory" and not player.spectator:
                self.rematch_votes.symmetric_difference_update({player.id})
                voters = {p.id for p in self.players.values() if not p.is_bot and not p.spectator and p.disconnected_at is None}
                if voters and voters == self.rematch_votes:
                    self._restart_lobby_locked()
                    for p in self.players.values():
                        p.ready = self._valid_build_locked(p)
                    self._update_countdown_locked()
            elif typ == "restart_match" and self.match_state == "victory":
                self._restart_lobby_locked()

    def _quick_fill_locked(self, player, size):
        sizes = (5, 10, 15) if self.selected_arena == "suncrest" else (5, 10)
        if type(size) is not int or size not in sizes or player.spectator or player.is_bot:
            return
        counts = {side: self._team_count_locked(side) for side in battleground.TEAMS}
        if max(counts.values()) > size:
            return
        if not player.team:
            player.team = next((side for side in battleground.TEAMS if counts[side] < size), None)
            if not player.team:
                return
            counts[player.team] += 1
        for bot in list(self.players.values()):
            if bot.is_bot:
                self.players.pop(bot.id)
        for side in battleground.TEAMS:
            for slot in range(size - counts[side]):
                # Guarantee some support without fixing a single class.
                role = "healer" if slot < size // 5 else ("tank" if slot == size // 5 else "balanced")
                self._add_bot_locked(side, "random", None, True, role)
        self._update_countdown_locked()

    def _team_count_locked(self, team: str) -> int:
        return sum(1 for p in self.players.values() if p.team == team and not p.is_bot and not p.spectator and p.disconnected_at is None)

    def _valid_build_locked(self, player: PvPPlayer) -> bool:
        valid_side = player.team == player.id if self.mode == "ffa" else player.team in {"blue", "red"}
        return (player.class_id in self.classes and valid_side and len(player.build) == BUILD_POINTS
                and all(self._choice_available_locked(player, choice) for choice in player.build)
                and sum(choice.startswith("spell:") for choice in player.build) <= MAX_PVP_SPELLS)

    def _equip_kit_locked(self, player: PvPPlayer) -> None:
        kits = bot_roles.KITS[player.bot_role] if player.is_bot and player.bot_role != bot_roles.BALANCED else PVP_KITS
        spells, stats = kits[player.class_id]
        player.build = [f"spell:{player.class_id}_{ability}" for ability in spells.split()]
        player.build.extend(f"stat:{stat}" for stat in stats.split())
        self._sync_loadout_locked(player)

    @staticmethod
    def _sync_loadout_locked(player: PvPPlayer) -> None:
        # Reserve existing bindings first, including deliberate gaps in the bar.
        player.abilities = [choice[6:] for choice in player.build if choice.startswith("spell:")]
        slots = {key: slot for key, slot in player.ability_slots.items() if key in player.abilities}
        free = (n for n in range(1, PVP_ACTION_SLOTS + 1) if n not in slots.values())
        for key in player.abilities:
            if key not in slots:
                slots[key] = next(free)
        player.ability_slots = slots

    def _set_ability_slot_locked(self, player: PvPPlayer, ability_id: str | None, slot: int) -> None:
        if ability_id and ability_id == self.form_skills.get(player.shapeshift_form):
            ability_id = "druid_moonfire"
        if not ability_id or ability_id not in player.abilities or not 1 <= slot <= PVP_ACTION_SLOTS:
            return
        current_slot = player.ability_slots.get(ability_id)
        if current_slot is None or current_slot == slot:
            return
        other_ability_id = next((known_id for known_id, assigned_slot in player.ability_slots.items() if known_id != ability_id and assigned_slot == slot), None)
        player.ability_slots[ability_id] = slot
        if other_ability_id:
            player.ability_slots[other_ability_id] = current_slot

    def _choice_available_locked(self, player: PvPPlayer, choice: str) -> bool:
        if not player.class_id or not isinstance(choice, str):
            return False
        if choice.startswith("spell:"):
            spell = self.abilities.get(choice[6:], {})
            return spell.get("classId") == player.class_id and not spell.get("formSkill")
        upgrade = PVP_ATTRIBUTES.get(choice[5:]) if choice.startswith("stat:") else None
        if not upgrade or (player.class_id == "rogue" and upgrade["stat"] == "maxResource"):
            return False
        return upgrade["mode"] != "mult" or bool(self.classes[player.class_id]["baseStats"].get(upgrade["stat"]))

    def _load_build_locked(self, player: PvPPlayer, msg: dict[str, Any]) -> None:
        # Local presets can outlive a balance change. Validate the entire build
        # before replacing the current choices, bindings or ready state.
        build, slots = msg.get("build"), msg.get("abilitySlots")
        if (msg.get("classId") != player.class_id or not isinstance(build, list)
                or not 1 <= len(build) <= BUILD_POINTS or not isinstance(slots, dict)
                or not all(self._choice_available_locked(player, choice) for choice in build)):
            return
        spells = [choice[6:] for choice in build if choice.startswith("spell:")]
        if (len(spells) > MAX_PVP_SPELLS or len(slots) != len(spells) or slots.keys() != set(spells)
                or not all(type(n) is int and 1 <= n <= PVP_ACTION_SLOTS for n in slots.values())
                or len(set(slots.values())) != len(slots)):
            return
        player.build = build.copy()
        player.ability_slots = slots.copy()
        self._sync_loadout_locked(player)
        player.ready = False
        self._preview_stats_locked(player)
        self._update_countdown_locked()

    def _toggle_build_locked(self, player: PvPPlayer, choice: str) -> None:
        if not self._choice_available_locked(player, choice):
            return
        if choice.startswith("spell:"):
            if choice in player.build:
                player.build.remove(choice)
            elif len(player.build) < BUILD_POINTS and len(player.abilities) < MAX_PVP_SPELLS:
                player.build.append(choice)
            else:
                return
            self._sync_loadout_locked(player)
        elif len(player.build) < BUILD_POINTS:
            player.build.append(choice)
        else:
            return
        player.ready = False
        self._preview_stats_locked(player)
        self._update_countdown_locked()

    def _preview_stats_locked(self, player: PvPPlayer) -> None:
        if not player.class_id:
            player.stats = {}
            return
        base = self.classes[player.class_id]["baseStats"]
        stats = dict(base)
        if self.selected_arena == "suncrest":
            stats["moveSpeed"] = suncrest.RUN_SPEED
        for choice in player.build:
            if not choice.startswith("stat:") or not self._choice_available_locked(player, choice):
                continue
            upgrade = PVP_ATTRIBUTES[choice[5:]]
            stat = upgrade["stat"]
            # Always a percentage of base, never compounding with repeated picks.
            stats[stat] += base[stat] * (upgrade["value"] - 1) if upgrade["mode"] == "mult" else upgrade["value"]
        stats["cooldownReduction"] = min(stats.get("cooldownReduction", 0), 0.35)
        stats["castSpeed"] = min(stats.get("castSpeed", 1), 1.5)
        stats["resourceCostMultiplier"] = max(stats.get("resourceCostMultiplier", 1), 0.65)
        player.stats = stats

    def _all_ready_locked(self) -> bool:
        active = [p for p in self.players.values() if not p.spectator and p.disconnected_at is None and p.team]
        return (len(active) >= 2 and len({p.team for p in active}) >= 2
                and any(not p.is_bot for p in active)
                and all(p.ready and self._valid_build_locked(p) for p in active))

    def _update_countdown_locked(self) -> None:
        if self._all_ready_locked():
            self.countdown_until = self.countdown_until or time.monotonic() + 3
        else:
            self.countdown_until = None

    def _start_match_locked(self) -> None:
        if not self._all_ready_locked():
            self.countdown_until = None
            return
        self.match_state = "running"
        if self.mode == "battleground":
            self.selected_arena = "suncrest" if self.arena_choice == "suncrest" else "emberfall"
            self.bg = suncrest.Battleground() if self.selected_arena == "suncrest" else emberfall.Battleground()
        else:
            self.bg = None
            self.selected_arena = random.choice(ARENA_POOLS[self.mode]) if self.arena_choice == "random" else self.arena_choice
        self.countdown_until = None
        self.gates_open_at = time.monotonic() + PREPARATION_SECONDS
        self.winner = None
        self.events.clear()
        self.ground_effects.clear()
        self.round_number += 1
        self.first_blood = False
        for p in self.players.values():
            p.spectator = not p.team or p.disconnected_at is not None
        active = [p for p in self.players.values() if not p.spectator]
        if self.mode == "ffa":
            random.shuffle(active)
        for index, player in enumerate(active):
            player.think_at = 0
            player.cover = bots.CoverPlan()
            player.rejoin_ticket = None if player.is_bot else new_ticket()
            if player.random_class:
                self._equip_bot_locked(player, bot_roles.roll(self.classes, player.bot_role))
            self._preview_stats_locked(player)
            self._sync_loadout_locked(player)
            player.y = 0
            if self.bg:
                team = [p for p in active if p.team == player.team]
                self.bg.spawn(self, player, team.index(player))
                if player.is_bot:
                    number = team.index(player)
                    names = battleground.CALLSIGNS[player.team]
                    name = names[number] if number < len(names) else f"{names[number % len(names)]}{number + 1}"
                    player.name = "Bot · " + name
            elif self.mode == "ffa":
                angle = index * math.tau / len(active)
                player.x = 17 * math.cos(angle)
                player.z = 17 * math.sin(angle)
                player.facing = math.atan2(-player.x, -player.z)
            else:
                team = [p for p in active if p.team == player.team]
                spawn_x = 18 if self.circular_arena else 26
                player.x = -spawn_x if player.team == "blue" else spawn_x
                player.z = (team.index(player) - (len(team) - 1) / 2) * min(3, 12 / max(1, len(team) - 1))
                player.facing = math.pi / 2 if player.team == "blue" else -math.pi / 2
            player.shield_until = player.stun_until = player.slow_until = player.slow_percent = 0
            player.slow_expirations.clear()
            player.fear_until = 0
            player.biggest_hit = 0
            player.surrendered = False
            player.hp = player.stats["maxHealth"]
            data = self.classes[player.class_id or "warrior"]
            player.resource = player.stats["maxResource"] if data.get("startingResource", 0) > 0 else 0
            player.preparation_rage = PREPARATION_RAGE if player.class_id == "warrior" else 0
            player.dead = False
            player.input = {}
            player.direction = None
            player.target_id = None
            player.ally_target_id = None
            player.cooldowns.clear()
            player.global_cooldown_until = 0
            player.auto_attack_at = self.gates_open_at + player.stats.get("autoAttackInterval", 1.5)
            player.casting = None
            player.shield = 0
            player.shield_ability = None
            player.dots.clear()
            player.hots.clear()
            player.stat_buffs.clear()
            player.active_effects.clear()
            player.stealth_until = 0
            player.battle = tactics.Battle()
            player.bond = dark.Bond()
            player.shapeshift_form = None
            player.jump_until = 0
            player.jump = player.look = None
            player.mount_health = 0
            player.charge = None
            player.damage_dealt = player.healing_done = player.damage_taken = 0
            player.kill_streak = player.kills = player.deaths = player.revives = 0
            player.honorable_kills = player.honor = player.flag_captures = player.flag_returns = 0

    def _restart_lobby_locked(self) -> None:
        self.match_state = "lobby"
        self.bg = None
        self.rematch_votes.clear()
        self.countdown_until = None
        self.winner = None
        self.gates_open_at = None
        self.events.clear()
        self.ground_effects.clear()
        for player_id in [pid for pid, p in self.players.items() if p.disconnected_at is not None]:
            self.players.pop(player_id, None)
        for player in self.players.values():
            player.rejoin_ticket = None
            player.spectator = False
            player.ready = player.is_bot
            player.end_match_vote = False
            player.dead = False
            self._sync_loadout_locked(player)
            player.battle = tactics.Battle()
            player.bond = dark.Bond()
            player.shapeshift_form = None
            player.stat_buffs.clear()
            player.active_effects.clear()
            player.cooldowns.clear()
            player.target_id = player.ally_target_id = player.casting = None
            player.mount_health = 0
            player.charge = None
            self._preview_stats_locked(player)
            player.hp = max(1, player.stats.get("maxHealth", 1))
            player.input = {}
            player.direction = None

    def _check_abandoned_match_locked(self, now: float) -> bool:
        if self.match_state not in ("running", "victory"):
            return False
        since = empty_since(self.players.values())
        if since is None:
            return False
        if now - since >= RECONNECT_SECONDS:
            if any(p.disconnected_at is None and not p.is_bot for p in self.players.values()):
                self._restart_lobby_locked()
            else:
                self._reset_locked()
        return True

    async def tick(self) -> None:
        async with self._lock:
            now = time.monotonic()
            dt = min(0.1, now - self._last_tick)
            self._last_tick = now
            if self.match_state == "lobby" and self.countdown_until and now >= self.countdown_until:
                self._start_match_locked()
            if self._check_abandoned_match_locked(now) or self.match_state != "running":
                return
            for player in list(self.players.values()):
                self._tick_player_locked(player, now, dt)
            self._tick_ground_effects_locked(now)
            if self.bg:
                self.bg.tick(self, now)
            self._check_winner_locked()

    def _tick_player_locked(self, player: PvPPlayer, now: float, dt: float) -> None:
        if (self.bg and not player.spectator and not player.surrendered
                and player.disconnected_at is not None and now - player.disconnected_at >= RECONNECT_SECONDS):
            player.surrendered = True
            self._eliminate_locked(player)
            return
        if player.dead or player.spectator:
            return
        self._expire_buffs_locked(player, now)
        self._tick_periodics_locked(player, now)
        if player.dead or player.disconnected_at is not None:
            return
        if player.is_bot:
            bots.drive(self, player, now, True)
        if player.shield_until and now >= player.shield_until:
            player.shield = 0
            player.shield_until = 0
        player.resource = min(player.stats.get("maxResource", 100), player.resource + player.stats.get("resourceRegen", 0) * dt)
        gates_open = self.gates_open_at is None or now >= self.gates_open_at
        if isinstance(player.charge, HeroicLeap):
            if player.charge.advance(player, dt):
                player.charge.land(self, player, True)
            return
        if player.charge:
            self._advance_charge_locked(player, now, dt)
            return
        if gates_open:
            tactics.tick_summons(self, player, now, dt, True)
            tactics.tick_control(self, player, now, dt, True)
            frozen = tactics.frozen(player, now)
            if not tactics.protected(player, now) and not frozen:
                dark.flee(self, player, now, dt, True)
            if now >= player.stun_until:
                dark.tick_demon(self, player, now, True, dt)
        if gates_open and now >= player.stun_until:
            previous_x, previous_z, previous_y = player.x, player.z, player.y
            dx, dz = motion.heading(player, now)
            if dx or dz:
                if frozen:
                    dx = dz = 0
                elif player.casting and now < player.casting["endAt"]:
                    # A movement key held through a root only starts moving now.
                    self._interrupt_movement_locked(player)
            slow = 1 - player.slow_percent if now < player.slow_until else 1
            speed = player.move_speed * slow
            if self.selected_arena == "suncrest" and player.y < 0 and not player.jump:
                speed *= suncrest.SWIM_FACTOR
            if tactics.moving_away(self, player, dx, dz, now, True):
                speed *= 1.10
            player.x += dx * speed * dt
            player.z += dz * speed * dt
            self._resolve_arena_position_locked(player, dt, previous_x, previous_z)
            if not player.jump and not player.is_bot and dt > 0 and previous_y - player.y > max(.35, speed * dt * 1.15):
                # Leaving a ledge without pressing Space starts a fall with no upward impulse.
                player.jump = motion.Jump(now-dt, previous_y, (dx, dz), 0.)
                player.jump_until = now + dt
            if player.jump:
                motion.land(player, now, player.y)
                if not player.jump and self.selected_arena == "suncrest" and player.y < -.8:
                    player.mount_health = 0
        if (gates_open and now >= player.stun_until and now >= player.auto_attack_at and player.target_id
                and not player.casting and not player.mounted):
            target = self.players.get(player.target_id)
            pet = tactics.find_pet(self, player, player.target_id, now)
            if pet and not tactics.active(player, tactics.DISARM, now):
                if self._distance(player, pet) <= player.stats["autoAttackRange"] and self._has_los_locked(player, pet):
                    raw = player.stats["autoAttackDamage"] + max(player.stats["attackPower"] * .35, player.stats["spellPower"] * .2)
                    tactics.hit_pet(self, player.id, pet, raw * self.damage_multiplier, "auto_attack")
                    player.auto_attack_at = now + player.stats["autoAttackInterval"]
                    player.stealth_until = 0
            elif not target and not pet:
                player.target_id = None
            elif (target and self._is_enemy_locked(player, target) and not target.dead and tactics.visible(player, target, now)
                  and not tactics.no_auto(player, target, now)):
                attack_range = player.stats.get("autoAttackRange", 2)
                if self._distance(player, target) <= attack_range and self._has_los_locked(player, target):
                    raw = player.stats.get("autoAttackDamage", 5) + max(player.stats.get("attackPower", 0) * 0.35, player.stats.get("spellPower", 0) * 0.2)
                    before = target.hp
                    self._damage_locked(player, target, raw, "physical", "auto_attack")
                    dark.on_swing(self, player, target, before-target.hp, now, True)
                    self._emit_locked({"type": "auto_attack", "sourceId": player.id, "targetId": target.id})
                    player.auto_attack_at = now + player.stats.get("autoAttackInterval", 1.5)
        if player.casting and "pulses" in player.casting:
            tactics.tick_channel(self, player, now, True)
            return
        if player.casting and "channelTick" in player.casting and now >= player.casting["channelTick"]:
            cast = player.casting
            target = self.players.get(cast["targetId"])
            ability = self.abilities[cast["abilityId"]]
            if not target or target.dead or not tactics.visible(player, target, now) or self._distance(player, target) > ability["range"] or not self._has_los_locked(player, target):
                stop_cast(player, now)
                return
            if cast["channelTick"] <= cast["endAt"] + 0.001:
                self._apply_effect_locked(player, target, ability, cast["channel"], None)
                cast["channelTick"] += cast["interval"]
        # All openings resolve with the other objective timers after combat,
        # so a shared frame doesn't favor the first player in the roster.
        if player.casting and now >= player.casting["endAt"] and not suncrest.opening(player):
            cast = player.casting
            stop_cast(player, now)
            if self.bg and cast["abilityId"] == battleground.WARHORSE:
                self.bg.finish_mount(self, player, now)
            elif "channel" in cast:
                self._emit_locked({"type": "cast_complete", "sourceId": player.id, "targetId": cast["targetId"], "abilityId": cast["abilityId"]})
            else:
                self._finish_cast_locked(player, cast["abilityId"], cast.get("targetId"), cast.get("groundPosition"), True)

    def _drive_bot_locked(self, player: PvPPlayer) -> None:
        bots.drive(self, player, time.monotonic(), True)

    def _route_bot_locked(self, player: PvPPlayer, target: PvPPlayer | bots.CoverSpot, sight: bool) -> None:
        x, z = target.x, target.z
        if self.selected_arena == "moonwake" and isinstance(target, PvPPlayer) and self._is_enemy_locked(player, target):
            x, z = moonwake.approach(player, target, self._arena_elapsed(time.monotonic()))
        if not self.circular_arena and target.y > 4 and player.y < 4:
            # Approach a ramp from its foot before climbing onto the deck.
            x = 7 if player.x >= 0 else -7
            sign = 1 if player.z >= 0 else -1
            z = sign * (11 if player.y <= 0 and (abs(player.x - x) > 1.5 or abs(player.z) < 9.5) else 3)
        elif (not sight or self.selected_arena == "moonwake") and player.y < 4:
            # Aim for the near tangent of the first obstructing pillar.
            dx, dz = x - player.x, z - player.z
            length = math.hypot(dx, dz) or 1
            for px, pz, radius in sorted(self.pillars, key=lambda p: math.hypot(player.x-p[0], player.z-p[1])):
                cross = (px - player.x) * dz - (pz - player.z) * dx
                projection = (px - player.x) * dx + (pz - player.z) * dz
                if 0 < projection < length ** 2 and abs(cross / length) < radius + .1:
                    side = math.copysign(radius + 1.4, cross)
                    x, z = px - side * dz / length, pz + side * dx / length
                    break
        bots.steer(player, x - player.x, z - player.z)

    def _resolve_arena_position_locked(self, player: PvPPlayer, dt: float, previous_x: float | None = None, previous_z: float | None = None) -> None:
        if self.bg:
            return self.bg.nav.resolve(player, dt, previous_x, previous_z)
        if self.circular_arena:
            scale = FFA_RADIUS / max(FFA_RADIUS, math.hypot(player.x, player.z))
            player.x *= scale
            player.z *= scale
            player.y = 0
        elif not self._is_inside_arena_boundary_locked(player.x, player.z):
            player.x, player.z = self._closest_arena_boundary_point_locked(player.x, player.z)
            # Keep the authoritative position just inside the visible rim. This
            # avoids numerical edge cases without creating a meaningful
            # invisible wall inside the playable arena.
            player.x *= 0.998
            player.z *= 0.998
        if player.y < 3.8:
            for px, pz, radius in self.pillars:
                dx, dz = player.x - px, player.z - pz
                dist = math.hypot(dx, dz)
                if dist < radius + .1:
                    if dist < 0.01:
                        dx, dz, dist = 1, 0, 1
                    scale = (radius + .1) / dist
                    player.x = px + dx * scale
                    player.z = pz + dz * scale
        if self.selected_arena == "moonwake":
            # Every face slopes continuously to the floor. No underpass or drop.
            player.y = moonwake.height(player.x, player.z)
            return
        target_y = self._surface_height_locked(player.x, player.z, player.y)
        if previous_x is not None and previous_z is not None and target_y > player.y:
            horizontal_step = math.hypot(player.x - previous_x, player.z - previous_z)
            max_climb = max(0.25, horizontal_step * 5 / RAMP_RUN + 0.08)
            if target_y - player.y > max_climb:
                # Stay on the floor when passing under the high end of a ramp.
                # At the low end slide along the slope instead of losing both axes.
                if player.y < .25 and target_y >= 1.35:
                    target_y = 0
                else:
                    for x, z in ((player.x, previous_z), (previous_x, player.z), (previous_x, previous_z)):
                        height = self._surface_height_locked(x, z, player.y)
                        if player.y < .25 and height >= 1.35:
                            height = 0
                        if height <= player.y + max_climb:
                            player.x, player.z, target_y = x, z, height
                            break
        if target_y < player.y - 0.2:
            player.y = max(target_y, player.y - 14 * dt)
        else:
            player.y = target_y

    @staticmethod
    def _arena_boundary_points_locked(clearance: float = 0) -> list[tuple[float, float]]:
        """Return the shared 40-point, notched Blade Gorge inner rim."""
        half_width = max(0.1, PVP_ARENA_HALF_WIDTH - clearance)
        half_depth = max(0.1, PVP_ARENA_HALF_DEPTH - clearance)
        points: list[tuple[float, float]] = []
        for index in range(PVP_ARENA_BOUNDARY_SEGMENTS):
            angle = index / PVP_ARENA_BOUNDARY_SEGMENTS * math.tau
            cos_angle, sin_angle = math.cos(angle), math.sin(angle)
            x_scale = half_width / abs(cos_angle) if abs(cos_angle) > 1e-9 else math.inf
            z_scale = half_depth / abs(sin_angle) if abs(sin_angle) > 1e-9 else math.inf
            rim_scale = min(x_scale, z_scale)
            notch_scale = PVP_ARENA_NOTCH_SCALE if index % 2 else 1.0
            points.append((cos_angle * rim_scale * notch_scale, sin_angle * rim_scale * notch_scale))
        return points

    @classmethod
    def _is_inside_arena_boundary_locked(cls, x: float, z: float, clearance: float = 0) -> bool:
        points = cls._arena_boundary_points_locked(clearance)
        inside = False
        previous_x, previous_z = points[-1]
        for current_x, current_z in points:
            crosses_scanline = (current_z > z) != (previous_z > z)
            if crosses_scanline:
                intersection_x = (previous_x - current_x) * (z - current_z) / (previous_z - current_z) + current_x
                if x < intersection_x:
                    inside = not inside
            previous_x, previous_z = current_x, current_z
        return inside

    @classmethod
    def _closest_arena_boundary_point_locked(cls, x: float, z: float) -> tuple[float, float]:
        points = cls._arena_boundary_points_locked()
        closest = points[0]
        closest_distance = math.inf
        for start, end in zip(points, points[1:] + points[:1]):
            start_x, start_z = start
            segment_x, segment_z = end[0] - start_x, end[1] - start_z
            segment_length_squared = segment_x * segment_x + segment_z * segment_z
            projection = ((x - start_x) * segment_x + (z - start_z) * segment_z) / segment_length_squared
            projection = max(0.0, min(1.0, projection))
            candidate = (start_x + segment_x * projection, start_z + segment_z * projection)
            distance = (x - candidate[0]) ** 2 + (z - candidate[1]) ** 2
            if distance < closest_distance:
                closest, closest_distance = candidate, distance
        return closest

    def _surface_height_locked(self, x: float, z: float, current_y: float) -> float:
        if self.bg:
            return self.bg.nav.surface(x, z, current_y)
        if self.selected_arena == "moonwake":
            return moonwake.height(x, z)
        if self.circular_arena:
            return 0
        # Four central ramps.
        if any(abs(x - center) <= 2.3 for center in (-7.0, 7.0)) and 4 <= abs(z) <= RAMP_OUTER_Z:
            return max(0, (RAMP_OUTER_Z - abs(z)) / RAMP_RUN * 5)
        if abs(x) <= 18 and abs(z) <= 4 and current_y > 2.2:
            return 5
        return 0

    def _select_target_locked(self, player: PvPPlayer, target_id: str) -> None:
        target = self.players.get(target_id)
        if tactics.find_pet(self, player, target_id, time.monotonic()):
            player.target_id, player.ally_target_id = target_id, None
            return
        if not target or target.spectator:
            return
        if self._is_enemy_locked(player, target) and not target.dead and tactics.visible(player, target, time.monotonic()):
            player.target_id, player.ally_target_id = target.id, None
        elif target.team == player.team:
            player.ally_target_id, player.target_id = target.id, None

    def _cycle_target_locked(self, player: PvPPlayer, ally: bool) -> None:
        candidates = [p for p in self.players.values() if not p.spectator and p.team == player.team and p.id != player.id] if ally else [p for p in self.players.values() if self._is_enemy_locked(player, p) and not p.dead and tactics.visible(player, p, time.monotonic())]
        candidates.sort(key=lambda p: self._distance(player, p))
        ids = [p.id for p in candidates]
        current = player.ally_target_id if ally else player.target_id
        next_id = ids[0] if ids and current not in ids else ids[(ids.index(current) + 1) % len(ids)] if ids else (player.id if ally else None)
        if ally:
            player.ally_target_id, player.target_id = next_id, None
        else:
            player.target_id, player.ally_target_id = next_id, None

    def _interrupt_movement_locked(self, player: PvPPlayer) -> None:
        if not player.casting:
            return
        self._emit_locked({"type": "cast_cancelled", "sourceId": player.id, "abilityId": player.casting["abilityId"]})
        stop_cast(player, time.monotonic())

    def _reject_cast_locked(self, player: PvPPlayer, ability_id: str, reason: str) -> None:
        now = time.monotonic()
        if player.is_bot or now - player.last_cast_error < 0.15:
            return
        player.last_cast_error = now
        self._emit_locked({"type": "cast_rejected", "sourceId": player.id,
                           "abilityId": ability_id, "status": reason})

    def _reserve_locked(self, player: PvPPlayer, now: float) -> float:
        if self.match_state == "running" and self.gates_open_at and now < self.gates_open_at:
            return player.preparation_rage
        return 0

    def _cast_locked(self, player: PvPPlayer, slot: int, ground_position: dict[str, Any] | None) -> None:
        if player.dead or player.spectator:
            return
        _, slots = tactics.action_bar(player, self.form_skills)
        ability_id = next((aid for aid, assigned in slots.items() if assigned == slot), None)
        if not ability_id:
            return
        ability = self.abilities[ability_id]
        now = time.monotonic()
        if ability_id == tactics.ICE_BLOCK and tactics.active(player, ability_id, now):
            return tactics.cancel_ice_block(self, player, now, pvp=True)
        if tactics.silenced(player, now):
            return self._reject_cast_locked(player, ability_id, "silenced")
        cast_time = ability.get("castTime", 0)
        if ability_id not in tactics.CHANNELS:
            cast_time /= max(0.1, player.stats.get("castSpeed", 1))
        if self.gates_open_at and now < self.gates_open_at:
            # FFA neighbours may already be in range. Allow a windup that lands
            # after the gates rise, never an early attack, channel or relocation.
            effects = {e["type"] for e in ability["effects"]}
            if (ability["targetType"] == "hybrid" or effects & {"blink", "disengage", "pull_ally", "ground_impact"}
                    or (ability_id == tactics.CIRCLE and any(s.kind == "circle" for s in player.battle.summons))):
                return self._reject_cast_locked(player, ability_id, "preparation")
            if ability["targetType"] == "enemy" and (now + cast_time < self.gates_open_at
                    or ability_id in tactics.CHANNELS or effects & {"siphon", "channel_damage"}):
                return self._reject_cast_locked(player, ability_id, "early_attack")
        if player.casting or player.charge:
            return self._reject_cast_locked(player, ability_id, "casting")
        if not self._ability_form_allowed_locked(player, ability):
            return self._reject_cast_locked(player, ability_id, "form")
        # Ice Block also uses stun_until for its self-immobilization.
        if ability_id in tactics.WEAPONS and tactics.active(player, tactics.DISARM, now):
            return self._reject_cast_locked(player, ability_id, "disarmed")
        if now < player.stun_until:
            controls = {e["abilityId"] for e in player.active_effects if e.get("stun") and now < e["endAt"]}
            can_blink = ability_id == "mage_blink" and not controls.intersection(tactics.CONTROL)
            can_free = ability_id == tactics.FREEDOM and controls and controls <= tactics.ROOTS
            if player.shield > 10000 or not (can_blink or can_free):
                return self._reject_cast_locked(player, ability_id, "stunned")
        if now < player.global_cooldown_until or now < player.cooldowns.get(ability_id, 0):
            return self._reject_cast_locked(player, ability_id, "cooldown")
        cost = tactics.ability_cost(player, ability)
        if player.resource + self._reserve_locked(player, now) < cost:
            return self._reject_cast_locked(player, ability_id, "resource")
        frozen = tactics.frozen(player, now)
        if frozen and tactics.requires_movement(player, ability):
            return self._reject_cast_locked(player, ability_id, "rooted")
        if cast_time > 0 and not frozen and (is_moving(player.input) or now < player.jump_until):
            return self._reject_cast_locked(player, ability_id, "moving")
        if ability["targetType"] == "hybrid":
            return tactics.dash(self, player, ability, ground_position, now, True, cost)
        if ability_id == tactics.CIRCLE:
            return tactics.circle(self, player, now, True)
        if ability["targetType"] == "ground":
            coordinates = (player.x, player.z) if ground_position is None else ground_coordinates(ground_position)
            if coordinates is None:
                return
            gx, gz = coordinates
            if self.bg:
                inside = self.bg.nav.inside(gx, gz)
            else:
                inside = math.hypot(gx, gz) <= FFA_RADIUS if self.circular_arena else self._is_inside_arena_boundary_locked(gx, gz)
            if not inside:
                return self._reject_cast_locked(player, ability_id, "bounds")
            if math.hypot(gx - player.x, gz - player.z) > ability.get("range", 0) + 0.05:
                return self._reject_cast_locked(player, ability_id, "range")
            point = PvPPlayer("", "", reconnect_token="", x=gx, z=gz, y=self._surface_height_locked(gx, gz, player.y))
            # Leap skips the movement grid in flight. Its landing must still
            # respect one-way hillsides, while ground spells can target them.
            if self.bg and ability_id == "warrior_heroic_leap" and point.y > player.y and self.bg.nav.downhill_only(gx, gz):
                return self._reject_cast_locked(player, ability_id, "bounds")
            if not self._has_los_locked(player, point):
                return self._reject_cast_locked(player, ability_id, "sight")
            ground_position = {"x": gx, "z": gz}
        target = self._ability_target_locked(player, ability, now)
        if ability["targetType"] == "enemy" and not target:
            pet = tactics.find_pet(self, player, player.target_id, now)
            if pet:
                if not any(e.get("amount") for e in ability["effects"]) or any(
                        e["type"] in {"siphon", "channel_damage"} or "ticks" in e for e in ability["effects"]):
                    return self._reject_cast_locked(player, ability_id, "target")
                target = pet
        if ability["targetType"] == "enemy" and not target and not player.is_bot:
            target = min(
                (other for other in self.players.values()
                 if self._is_enemy_locked(player, other) and not other.dead and not other.surrendered
                 and tactics.visible(player, other, now) and self._distance(player, other) <= ability["range"]
                 and self._has_los_locked(player, other)),
                key=lambda other: self._distance(player, other), default=None,
            )
            if target:
                self._select_target_locked(player, target.id)
        if ability["targetType"] != "ground":
            # Self-cast traps and totems always originate at the caster.
            ground_position = None
            if not target:
                return self._reject_cast_locked(player, ability_id, "target")
            if self._distance(player, target) > ability.get("range", 0):
                return self._reject_cast_locked(player, ability_id, "range")
            if target is not player and not self._has_los_locked(player, target):
                return self._reject_cast_locked(player, ability_id, "sight")
            if ability["targetType"] == "ally" and (target.surrendered or target.dead != any(e["type"] == "revive" for e in ability["effects"])):
                return
        target_id = target.id if target else None
        if cast_time > 0:
            player.mount_health = 0
            gcd = self.constants["globalCooldown"] * (1 - player.stats.get("cooldownReduction", 0)) if ability.get("globalCooldown") else 0
            player.global_cooldown_until = now + gcd
            player.casting = {"abilityId": ability_id, "targetId": target_id, "groundPosition": ground_position,
                              "startAt": now, "endAt": now + cast_time, "duration": cast_time}
            if self.gates_open_at and now < self.gates_open_at:
                player.casting["swingFrom"] = self.gates_open_at
            if ability_id == "warlock_siphon_life" or ability_id in tactics.CHANNELS:
                dark.begin_siphon(player, ability, now, cost)
            channel = next((e for e in ability["effects"] if e["type"] == "channel_damage"), None)
            if channel:
                interval = channel["tickInterval"] / player.stats["castSpeed"]
                player.casting.update(channel=channel, channelTick=now + interval, interval=interval)
                player.resource -= cost
                player.cooldowns[ability_id] = now + ability["cooldown"] * (1 - player.stats["cooldownReduction"])
            self._emit_locked({"type": "cast", "sourceId": player.id, "targetId": target_id, "abilityId": ability_id, "castTime": cast_time})
            if (channel or "pulses" in player.casting) and tactics.direct_spell(ability):
                counter = tactics.counter(self, player, target, now, True)
                if counter == "reflected":
                    tactics.reflect(self, player, target, ability, now)
                if counter:
                    stop_cast(player, now)
        else:
            self._finish_cast_locked(player, ability_id, target_id, ground_position, False)

    def _ability_target_locked(self, player: PvPPlayer, ability: dict[str, Any], now: float) -> PvPPlayer | None:
        if ability["targetType"] == "self":
            return player
        if ability["targetType"] == "enemy":
            target = self.players.get(player.target_id or "")
            return target if target and self._is_enemy_locked(player, target) and not target.dead and tactics.visible(player, target, now) else None
        if ability["targetType"] == "ally":
            target = self.players.get(player.ally_target_id or "") or player
            return target if target.team == player.team else player
        return None

    @staticmethod
    def _ability_form_allowed_locked(player: PvPPlayer, ability: dict[str, Any]) -> bool:
        """Keep druid form requirements identical to the cooperative ruleset."""
        required = ability.get("requiredForm")
        if required is None:
            return True
        if required == "none":
            return player.shapeshift_form is None
        return player.shapeshift_form == required

    def _finish_cast_locked(self, player: PvPPlayer, ability_id: str, target_id: str | None, ground: dict[str, Any] | None, started: bool) -> None:
        ability = self.abilities[ability_id]
        now = time.monotonic()
        cost = tactics.ability_cost(player, ability)
        reserve = min(cost, self._reserve_locked(player, now))
        if player.dead or player.resource < cost - reserve or now < player.cooldowns.get(ability_id, 0):
            return
        target = self.players.get(target_id or "") if target_id else player if ability["targetType"] == "self" else None
        if ability["targetType"] == "ally" and (not target or target.team != player.team):
            target = player
        if ability["targetType"] == "enemy":
            if not target:
                target = tactics.find_pet(self, player, target_id, now)
                if not target:
                    return
            elif (not self._is_enemy_locked(player, target) or target.dead or not tactics.visible(player, target, now)
                  or tactics.protected(target, now)):
                return
        if ability["targetType"] == "ally" and tactics.protected(target, now):
            return self._reject_cast_locked(player, ability_id, "target")
        if target and self._distance(player, target) > ability.get("range", 0):
            return self._reject_cast_locked(player, ability_id, "range")
        if target is not None and target is not player and not self._has_los_locked(player, target):
            return self._reject_cast_locked(player, ability_id, "sight")
        if not tactics.execute_allowed(ability, target):
            return self._reject_cast_locked(player, ability_id, "execute")
        player.mount_health = 0
        player.preparation_rage -= reserve
        player.resource -= cost - reserve
        cdr = player.stats.get("cooldownReduction", 0)
        player.cooldowns[ability_id] = now + ability.get("cooldown", 0) * (1 - cdr)
        if ability.get("globalCooldown") and not started:
            player.global_cooldown_until = now + self.constants["globalCooldown"] * (1 - cdr)
        event = {"type": "cast_complete", "sourceId": player.id, "targetId": target.id if target else None, "abilityId": ability_id}
        if any(e["type"] == "cone_damage" for e in ability["effects"]):
            event["facing"] = player.facing
        if ground and ability["targetType"] == "ground":
            event.update(x=ground["x"], z=ground["z"])
        if ability_id != "warrior_charge":
            self._emit_locked(event)
        if isinstance(target, tactics.Summon):
            player.stealth_until = 0
            return tactics.direct_pet_hit(self, player, target, ability)
        if tactics.direct_spell(ability):
            counter = tactics.counter(self, player, target, now, True)
            if counter == "reflected":
                tactics.reflect(self, player, target, ability, now)
            if counter:
                return
        if ability["effects"][0]["type"] in ("tactical", "silence"):
            if ability["targetType"] == "enemy":
                player.stealth_until = 0
            return tactics.apply(self, player, target, ability, now, True)
        for effect in ability.get("effects", []):
            self._apply_effect_locked(player, target, ability, effect, ground)
        if self.bg and (battleground.immune(player, now) or now < player.stealth_until):
            self.bg.drop(self, player, now)

    def _apply_effect_locked(self, source: PvPPlayer, target: PvPPlayer | None, ability: dict[str, Any], effect: dict[str, Any], ground: dict[str, Any] | None) -> None:
        typ = effect.get("type")
        amount = effect.get("amount", 0) + source.stats.get(effect.get("scaling", {}).get("stat", ""), 0) * effect.get("scaling", {}).get("coefficient", 0)
        if typ == "conjure_food":
            def resolve(point):
                self._resolve_arena_position_locked(point, 1)
                return abs(point.y - source.y) < 1.5 and self._has_los_locked(source, point)
            self.ground_effects.extend(conjure_rolls(source, effect, time.monotonic(), resolve))
            return
        if typ == "totem" and effect.get("totemType") == "healing":
            amount = effect.get("healAmount", 0) + source.stats.get(effect.get("healScaling", {}).get("stat", ""), 0) * effect.get("healScaling", {}).get("coefficient", 0)
        elif typ == "totem" and effect.get("totemType") == "searing":
            amount = effect.get("damageAmount", 0) + source.stats.get(effect.get("damageScaling", {}).get("stat", ""), 0) * effect.get("damageScaling", {}).get("coefficient", 0)
        radius = effect.get("radius", 0)
        gates_open = self.gates_open_at is None or time.monotonic() >= self.gates_open_at
        enemies = self._enemy_effect_targets_locked(source, target, radius) if gates_open else []
        allies = self._ally_effect_targets_locked(source, target, radius)
        if dark.apply(self, source, enemies, ability["id"], effect, amount, time.monotonic(), True):
            return
        if typ in ("cone_damage", "cone_slow"):
            threshold = math.cos(math.radians(effect["angle"]) / 2)
            enemies = [p for p in enemies if math.cos(math.atan2(p.x-source.x, p.z-source.z) - source.facing) >= threshold]
        if gates_open and typ in {"damage", "cone_damage"} and radius:
            tactics.hit_pets(self, source, target or source, radius, amount, ability["id"], time.monotonic(),
                             threshold if typ == "cone_damage" else None)
        if typ == "chain_lightning" and enemies:
            current = enemies[0]
            visited = set()
            for _ in range(effect["jumps"] + 1):
                visited.add(current.id)
                self._damage_locked(source, current, amount, effect["school"], ability["id"])
                candidates = [p for p in self._enemy_effect_targets_locked(source, current, effect["jumpRange"]) if p.id not in visited]
                if not candidates:
                    break
                current = min(candidates, key=lambda p: self._distance(current, p))
                amount *= effect["jumpFalloff"]
        elif typ in {"damage", "cone_damage", "channel_damage"}:
            for victim in enemies:
                self._damage_locked(source, victim, amount, effect.get("school", "physical"), ability["id"])
        elif typ == "execute_damage":
            for victim in enemies:
                mult = effect.get("executeMultiplier", 2.5) if victim.hp / max(1, victim.stats["maxHealth"]) <= effect.get("executeThreshold", 0.35) else 1
                self._damage_locked(source, victim, amount * mult, effect.get("school", "physical"), ability["id"])
        elif typ == "charge" and enemies:
            source.charge = Charge(enemies[0].id, amount, ability["range"])
        elif typ == "backstep":
            if enemies:
                victim = enemies[0]
                source.x = victim.x - math.sin(victim.facing) * effect["behindDistance"]
                source.z = victim.z - math.cos(victim.facing) * effect["behindDistance"]
                source.y = victim.y
                if self.bg:
                    self._resolve_arena_position_locked(source, .1, victim.x, victim.z)
                else:
                    self._resolve_arena_position_locked(source, 0.1)
                source.facing = math.atan2(victim.x - source.x, victim.z - source.z)
                self._damage_locked(source, victim, amount, effect.get("school", "physical"), ability["id"])
        elif typ == "dot":
            for victim in enemies:
                victim.dots = [d for d in victim.dots if not (d["sourceId"] == source.id and d["abilityId"] == ability["id"])]
                victim.dots.append({"sourceId": source.id, "abilityId": ability["id"], "amount": amount, "school": effect.get("school", "magic"), "nextTick": time.monotonic() + effect.get("tickInterval", 1), "endAt": time.monotonic() + effect.get("duration", 3), "tickInterval": effect.get("tickInterval", 1)})
                self._status_locked(source, victim, ability["id"], "debuff", effect.get("duration", 3))
        elif typ in {"slow", "cone_slow"}:
            for victim in enemies:
                tactics.slow(self, source, victim, ability["id"], effect.get("slowPercent", .3),
                             min(4, effect.get("duration", 3)), time.monotonic(), True)
        elif typ == "root":
            now = time.monotonic()
            for victim in enemies:
                duration = tactics.control_duration(victim, ability["id"], effect["duration"], now)
                if duration <= 0:
                    continue
                victim.jump_until = 0
                if victim.charge:
                    self._interrupt_attack_locked(victim, now, "rooted")
                self._status_locked(source, victim, ability["id"], "debuff", duration)
        elif typ == "stun":
            for victim in enemies:
                self._stun_locked(source, victim, ability["id"], effect.get("duration", 2))
        elif typ in {"heal", "heal_percent"}:
            for ally in allies:
                if ally.dead or tactics.protected(ally, time.monotonic()):
                    continue
                raw = ally.stats["maxHealth"] * effect.get("percent", 0) if typ == "heal_percent" else amount
                healed = min(raw, ally.stats["maxHealth"] - ally.hp)
                ally.hp += healed
                source.healing_done += healed
                self._emit_locked({"type": "heal", "sourceId": source.id, "targetId": ally.id, "amount": round(healed, 1), "abilityId": ability["id"]})
        elif typ == "hot":
            now = time.monotonic()
            interval = effect.get("tickInterval", 1)
            for ally in allies:
                if ally.dead:
                    continue
                ally.hots = [h for h in ally.hots if not (h["sourceId"] == source.id and h["abilityId"] == ability["id"])]
                # Give support casts on teammates an immediate first pulse
                # against focus fire, without increasing solo sustain.
                ally.hots.append({"sourceId": source.id, "abilityId": ability["id"], "amount": amount,
                                  "nextTick": now + interval if ally is source else now,
                                  "endAt": now + effect.get("duration", 4), "tickInterval": interval})
                self._status_locked(source, ally, ability["id"], "buff", effect.get("duration", 4))
        elif typ == "revive" and target and target.team == source.team and target.dead and not target.surrendered:
            target.dead = False
            target.hp = max(1, min(target.stats["maxHealth"], amount or target.stats["maxHealth"] * 0.35))
            target.resource = min(target.stats["maxResource"], target.stats["maxResource"] * 0.25)
            source.revives += 1
            self._emit_locked({"type": "revive", "sourceId": source.id, "targetId": target.id, "amount": round(target.hp, 1), "abilityId": ability["id"]})
        elif typ == "shield":
            if ability["id"] == tactics.FROST_SHIELD:
                tactics.grant_frost_shield(self, source, amount, effect["duration"], time.monotonic(), True)
                return
            for ally in allies:
                # A weaker, longer barrier must not extend an existing immunity.
                if ally.dead or (ally.shield > amount and time.monotonic() < ally.shield_until):
                    continue
                ally.shield = amount
                ally.shield_ability = ability["id"]
                ally.shield_until = time.monotonic() + effect.get("duration", 6)
                self._status_locked(source, ally, ability["id"], "buff", effect.get("duration", 6))
        elif typ in {"stat_buff", "auto_haste"}:
            stat = "autoAttackInterval" if typ == "auto_haste" else effect["stat"]
            multiplier = 1 / max(1, effect["multiplier"]) if typ == "auto_haste" else effect.get("multiplier", 1)
            now = time.monotonic()
            expires = now + effect["duration"]
            for ally in allies:
                if ally.dead:
                    continue
                ally.stat_buffs = [b for b in ally.stat_buffs if b["stat"] != stat or b["abilityId"] != ability["id"]]
                ally.stat_buffs.append({
                    "stat": stat, "multiplier": multiplier, "add": effect.get("add", 0),
                    "endAt": expires, "abilityId": ability["id"],
                })
                self._rebuild_stats_locked(ally)
                if typ == "auto_haste":
                    # Haste cannot bank a free shot while the cages are closed.
                    start = max(now, self.gates_open_at or now)
                    if start < expires:
                        ally.auto_attack_at = min(ally.auto_attack_at, start + ally.stats["autoAttackInterval"])
                self._status_locked(source, ally, ability["id"], "buff", effect["duration"])
        elif typ == "resource":
            source.resource = min(source.stats.get("maxResource", 100), source.resource + amount)
        elif typ == "immobilize":
            source.input = {}
            source.direction = None
            source.stun_until = max(source.stun_until, time.monotonic() + effect.get("duration", 4))
            self._status_locked(source, source, ability["id"], "buff", effect.get("duration", 4))
        elif typ == "stealth":
            duration = effect.get("duration", 5)
            source.stealth_until = max(source.stealth_until, time.monotonic() + duration)
            source.target_id = None
            for opponent in self.players.values():
                if self._is_enemy_locked(source, opponent) and opponent.target_id == source.id and not tactics.visible(opponent, source, time.monotonic()):
                    opponent.target_id = None
            self._status_locked(source, source, ability["id"], "buff", duration)
        elif typ == "shapeshift":
            hp_fraction = source.hp / source.stats["maxHealth"]
            source.active_effects = [e for e in source.active_effects if e["abilityId"] not in ("druid_bear_form", "druid_cat_form")]
            requested_form = effect["form"]
            source.shapeshift_form = None if source.shapeshift_form == requested_form else requested_form
            self._rebuild_stats_locked(source)
            if source.shapeshift_form:
                self._status_locked(source, source, ability["id"], "buff", 86400)
            source.hp = source.stats["maxHealth"] * hp_fraction
        elif typ in {"aura_damage", "ground_aoe", "ground_impact", "trap", "totem"}:
            x = float(ground.get("x", source.x)) if ground else source.x
            z = float(ground.get("z", source.z)) if ground else source.z
            if typ == "ground_impact":
                source.charge = HeroicLeap(source.x, source.z, x, z, amount)
                return
            if typ == "aura_damage":
                self._status_locked(source, source, ability["id"], "buff", effect["duration"])
            self._effect_seq += 1
            duration = effect.get("duration", 0.2 if typ == "ground_impact" else 5)
            self.ground_effects.append({
                "id": f"pvp_effect_{self._effect_seq}", "type": effect.get("groundEffectType", typ),
                "sourceId": source.id, "abilityId": ability["id"],
                "x": x, "y": self._surface_height_locked(x, z, source.y), "z": z,
                "radius": effect.get("radius", 3), "amount": amount, "school": effect.get("school", "physical"),
                "friendly": typ == "totem" and effect.get("totemType") == "healing",
                "aura": typ == "aura_damage", "oneShot": typ in {"trap", "ground_impact"},
                "totem": typ == "totem", "totemType": effect.get("totemType"),
                "slowPercent": effect.get("slowPercent", 0), "slowDuration": effect.get("slowDuration", 1.5),
                "stunDuration": effect.get("stunDuration", 0), "nextTick": time.monotonic(),
                "tickInterval": effect.get("tickInterval", 0.75), "expiresAt": time.monotonic() + duration,
            })
        elif typ == "knockback":
            now = time.monotonic()
            for victim in enemies:
                if tactics.protected(victim, now) or victim.shield > 10000:
                    continue
                self._interrupt_attack_locked(victim, now, "knockback")
                if victim.target_id:
                    victim.auto_attack_at = max(victim.auto_attack_at, now + victim.stats.get("autoAttackInterval", 1.5))
                previous_x, previous_z = victim.x, victim.z
                dx, dz = victim.x - source.x, victim.z - source.z
                length = math.hypot(dx, dz) or 1
                victim.x += dx / length * effect.get("distance", 4)
                victim.z += dz / length * effect.get("distance", 4)
                self._resolve_arena_position_locked(victim, 0.1, previous_x, previous_z)
        elif typ == "pull_ally" and target and target.team == source.team:
            target.x, target.z, target.y = source.x, source.z, source.y
        elif typ == "disengage":
            previous_x, previous_z = source.x, source.z
            source.x -= math.sin(source.facing) * effect.get("distance", 6)
            source.z -= math.cos(source.facing) * effect.get("distance", 6)
            self._resolve_arena_position_locked(source, 0.1, previous_x, previous_z)
        elif typ == "blink":
            source.stun_until = 0
            source.active_effects = [e for e in source.active_effects
                                     if not e.get("stun") and e["abilityId"] != tactics.FROST_NOVA]
            previous_x, previous_z = source.x, source.z
            source.x += math.sin(source.facing) * effect.get("distance", 7)
            source.z += math.cos(source.facing) * effect.get("distance", 7)
            self._resolve_arena_position_locked(source, 0.1, previous_x, previous_z)

    def _advance_charge_locked(self, player: PvPPlayer, now: float, dt: float) -> None:
        charge = player.charge
        target = self.players.get(charge.target_id)
        if (not target or target.dead or target.disconnected_at is not None or not tactics.visible(player, target, now)
                or now < player.stun_until or not self._has_los_locked(player, target)):
            player.charge = None
            return
        ability_id = "warrior_charge"
        effect = self.abilities[ability_id]["effects"][0]
        x, z = player.x, player.z
        charge.advance(player, target, effect, dt)
        self._resolve_arena_position_locked(player, dt, x, z)
        if self._distance(player, target) > effect["stopDistance"] + .05:
            if charge.remaining <= 0 or (x == player.x and z == player.z):
                player.charge = None
            return
        player.charge = None
        self._emit_locked({"type": "cast_complete", "sourceId": player.id, "targetId": target.id, "abilityId": ability_id})
        self._stun_locked(player, target, ability_id, effect["stunDuration"])
        self._damage_locked(player, target, charge.amount, effect["school"], ability_id)

    def _interrupt_attack_locked(self, target: PvPPlayer, now: float, reason: str) -> None:
        if target.casting or target.charge:
            interrupted = target.casting["abilityId"] if target.casting else ("warrior_heroic_leap" if isinstance(target.charge, HeroicLeap) else "warrior_charge")
            self._emit_locked({"type": "cast_cancelled", "sourceId": target.id,
                               "abilityId": interrupted, "status": reason})
            stop_cast(target, now)
            target.charge = None

    def _stun_locked(self, source: PvPPlayer, target: PvPPlayer, ability_id: str, duration: float) -> float:
        now = time.monotonic()
        duration = tactics.control_duration(target, ability_id, duration, now)
        if duration <= 0:
            return 0
        self._interrupt_attack_locked(target, now, "stunned")
        target.stun_until = max(target.stun_until, now + duration)
        self._status_locked(source, target, ability_id, "debuff", duration)
        target.active_effects[-1]["stun"] = True
        return duration

    def _enemy_effect_targets_locked(self, source: PvPPlayer, target: PvPPlayer | None, radius: float) -> list[PvPPlayer]:
        if radius:
            center = target or source
            return [p for p in self.players.values() if self._is_enemy_locked(source, p) and not p.dead and self._distance(center, p) <= radius and self._has_los_locked(center, p)]
        return [target] if target and self._is_enemy_locked(source, target) and not target.dead else []

    def _ally_effect_targets_locked(self, source: PvPPlayer, target: PvPPlayer | None, radius: float) -> list[PvPPlayer]:
        center = target or source
        if radius:
            return [p for p in self.players.values() if p.team == source.team and not p.spectator and self._distance(center, p) <= radius and self._has_los_locked(center, p)]
        return [center] if center.team == source.team else [source]

    def _damage_locked(self, source: PvPPlayer, target: PvPPlayer, raw: float, school: str, ability_id: str, *,
                       periodic=False, pet: tactics.Summon | None = None) -> None:
        if not self._is_enemy_locked(source, target) or target.dead or source.dead:
            return
        now = time.monotonic()
        if tactics.protected(target, now):
            return
        if not periodic and (ability_id == "auto_attack" or self.abilities.get(ability_id, {}).get("targetType") == "enemy"):
            target, scale = tactics.intercept(self, target, now)
            raw *= scale
            if tactics.protected(target, now):
                return
        raw *= tactics.damage_factor(self, source, ability_id)
        if self.bg:
            if tactics.active(source, battleground.BERSERK, now):
                raw *= 1.30
            if tactics.active(target, battleground.BERSERK, now):
                raw *= 1.10
        mitigation = target.stats.get("armor" if school == "physical" else "resistance", 0)
        mark = .05 if tactics.active(target, tactics.MARK, now, source.id) else 0
        critical = random.random() < source.stats.get("critChance", 0) + mark
        damage = raw * (source.stats.get("critMultiplier", 1.5) if critical else 1) * 100 / (100 + mitigation) * self.damage_multiplier
        if ability_id == "deathknight_plague_presence":
            damage, critical = raw, False
        else:
            damage = target.bond.mitigate(damage)
        if damage > 0 and not periodic:
            if pet and pet.kind in {"wolf", "spirit", "ghoul", "succubus"}:
                tactics.frost_shield_slow(self, target, pet, now, True)
            elif not pet and tactics.melee_attack(self, source, ability_id):
                tactics.frost_shield_slow(self, target, source, now, True)
        if self.selected_arena == "moonwake" and moonwake.protected(target, self._arena_elapsed(now)):
            damage *= 1 - moonwake.PROTECTION
        damage = tactics.absorb_frost(target, damage, now)
        absorbed = min(target.shield, damage)
        target.shield -= absorbed
        if absorbed and not target.shield:
            target.shield_until = 0
            target.active_effects[:] = [e for e in target.active_effects if e["abilityId"] != "priest_barrier"]
        damage = min(target.hp, damage - absorbed)
        if damage > 0 and not periodic and suncrest.opening(target):
            self._interrupt_attack_locked(target, now, "damage")
        if self.bg and damage > 0 and tactics.active(target, battleground.RESTORATION, now):
            tactics.cancel_buff(self, target, battleground.RESTORATION, now, True)
        tactics.damaged(self, source, target, damage, ability_id, now, True)
        dark.shorten_siphon(target, damage, now)
        target.hp = max(0, target.hp - damage)
        self._damage_mount_locked(target, damage)
        source.damage_dealt += damage
        source.biggest_hit = max(source.biggest_hit, damage)
        target.damage_taken += damage
        source.stealth_until = 0
        if target.class_id == "warrior":
            target.resource = min(target.stats["maxResource"], target.resource + damage * 0.3)
        if source.class_id == "warrior":
            source.resource = min(source.stats.get("maxResource", 100), source.resource + damage * 0.2 + 3)
        self._emit_locked({"type": "damage", "sourceId": source.id, "targetId": target.id, "amount": round(damage, 1), "school": school, "abilityId": ability_id, "critical": critical})
        if target.hp <= 0:
            self._eliminate_locked(target, source)

    def _damage_mount_locked(self, target: PvPPlayer, damage: float) -> None:
        if target.mounted and damage > 0:
            target.mount_health = max(0., target.mount_health - damage)
            if not target.mounted and target.hp > 0:
                self._emit_locked(dict(type="dismount", sourceId=target.id, status="damage"))

    def _eliminate_locked(self, target: PvPPlayer, source: PvPPlayer | None = None) -> None:
        if target.dead:
            return
        target.hp = 0
        target.dead = True
        target.mount_health = 0
        target.kill_streak = 0
        target.charge = None
        target.input = {}
        target.direction = None
        target.casting = None
        target.deaths += 1
        target.battle.summons.clear()
        target.dots.clear()
        target.hots.clear()
        if self.bg:
            self.bg.drop(self, target, time.monotonic())
            self.bg.routes.pop(target.id, None)
            self.bg.trails.pop(target.id, None)
            target.shield = target.shield_until = target.stealth_until = target.jump_until = 0
            target.stun_until = target.slow_until = target.slow_percent = target.fear_until = 0
            target.slow_expirations.clear()
            target.shield_ability = target.shapeshift_form = None
            target.target_id = target.ally_target_id = None
            target.battle = tactics.Battle(serial=target.battle.serial)
            target.bond = dark.Bond()
            target.stat_buffs.clear()
            target.active_effects.clear()
            self._preview_stats_locked(target)
        event = {"type": "death", "sourceId": source.id if source else None, "targetId": target.id}
        if source and self._is_enemy_locked(source, target):
            source.kills += 1
            if self.bg:
                # Award nearby allies (including healers) credit, once per kill.
                for ally in self.players.values():
                    if (ally.team == source.team and not ally.dead and not ally.spectator and
                            (ally is source or self._distance(ally, target) <= 45)):
                        ally.honorable_kills += 1
                        ally.honor += 2
            source.kill_streak += 1
            event.update(firstBlood=not self.first_blood, streak=source.kill_streak, killerClass=source.class_id)
            self.first_blood = True
        self._emit_locked(event)

    def _tick_periodics_locked(self, player: PvPPlayer, now: float) -> None:
        for dot in list(player.dots):
            if dot["abilityId"] == tactics.PACT:
                tactics.debt_tick(self, player, dot, now, True)
                if player.dead:
                    return
                continue
            if now >= dot["endAt"]:
                player.dots.remove(dot)
            elif now >= dot["nextTick"]:
                source = self.players.get(dot["sourceId"])
                if source and not source.dead:
                    self._damage_locked(source, player, dot["amount"], dot["school"], dot["abilityId"], periodic=True)
                    if "ticks" in dot and not player.dead:
                        dot["ticks"] -= 1
                        if not dot["ticks"]:
                            player.dots.remove(dot)
                    if player.dead:
                        return
                dot["nextTick"] = now + dot["tickInterval"]
        if tactics.protected(player, now):
            return
        for hot in list(player.hots):
            if hot["abilityId"] in ("mage_conjure_food", battleground.RESTORATION):
                tick_roll(self, player, hot, now)
                continue
            if now >= hot["endAt"]:
                player.hots.remove(hot)
            elif now >= hot["nextTick"]:
                source = self.players.get(hot["sourceId"])
                if source and not source.dead and source.team == player.team:
                    healed = min(hot["amount"], player.stats["maxHealth"] - player.hp)
                    player.hp += healed
                    source.healing_done += healed
                    self._emit_locked({"type": "heal", "sourceId": source.id, "targetId": player.id, "amount": round(healed, 1), "abilityId": hot["abilityId"]})
                hot["nextTick"] = now + hot["tickInterval"]

    def _tick_ground_effects_locked(self, now: float) -> None:
        for effect in list(self.ground_effects):
            source = self.players.get(effect["sourceId"])
            if now >= effect["expiresAt"] or not source or source.dead:
                self.ground_effects.remove(effect)
                continue
            if effect["type"] == "cinnamon_roll":
                origin = PvPPlayer("", "", reconnect_token="", x=effect["x"], y=effect["y"], z=effect["z"])
                collect_roll(self, effect, source, now, lambda p: self._has_los_locked(origin, p))
                continue
            if self.gates_open_at and now < self.gates_open_at and not effect["friendly"]:
                continue
            if effect.get("aura"):
                effect.update(x=source.x, y=source.y, z=source.z)
            if now < effect["nextTick"]:
                continue
            origin = PvPPlayer("", "", reconnect_token="", x=effect["x"], y=effect["y"], z=effect["z"])
            candidates = [
                p for p in self.players.values() if not p.dead and not p.spectator and
                (p.team == source.team) == bool(effect["friendly"]) and abs(p.y - effect["y"]) < 2.2 and
                math.hypot(p.x - effect["x"], p.z - effect["z"]) <= effect["radius"] and self._has_los_locked(origin, p)
            ]
            candidates = [p for p in candidates if not tactics.protected(p, now)]
            if not effect["friendly"] and not effect.get("totem") and not effect.get("oneShot"):
                tactics.hit_pets(self, source, origin, effect["radius"], effect["amount"], effect["abilityId"], now)
            if effect.get("totemType") == "searing" and candidates:
                candidates = [min(candidates, key=lambda p: self._distance(p, origin))]
            for target in candidates:
                if effect["friendly"]:
                    healed = min(effect["amount"], target.stats["maxHealth"] - target.hp)
                    target.hp += healed
                    source.healing_done += healed
                    if healed:
                        self._emit_locked({"type": "heal", "sourceId": source.id, "targetId": target.id, "amount": round(healed, 1), "abilityId": effect["abilityId"]})
                else:
                    if effect["amount"]:
                        self._damage_locked(source, target, effect["amount"], effect["school"], effect["abilityId"])
                    if effect.get("slowPercent") and not tactics.active(target, tactics.FREEDOM, now):
                        tactics.add_slow(target, effect["slowPercent"], effect["slowDuration"], now)
                    if effect.get("stunDuration"):
                        self._stun_locked(source, target, effect["abilityId"], effect["stunDuration"])
            if effect.get("oneShot") and candidates:
                self.ground_effects.remove(effect)
                continue
            effect["nextTick"] = now + effect["tickInterval"]

    def _rebuild_stats_locked(self, player: PvPPlayer) -> None:
        # Forms and temporary buffs may end in either order. Always derive
        # their combination from the original build to avoid permanent boosts.
        self._preview_stats_locked(player)
        if player.shapeshift_form:
            form = self.abilities[f"druid_{player.shapeshift_form}_form"]["effects"][0]
            for stat, multiplier in form.get("statMultipliers", {}).items():
                player.stats[stat] *= multiplier
            for stat, add in form.get("statAdds", {}).items():
                player.stats[stat] += add
        for buff in player.stat_buffs:
            stat = buff["stat"]
            player.stats[stat] = player.stats[stat] * buff["multiplier"] + buff["add"]

    def _expire_buffs_locked(self, player: PvPPlayer, now: float) -> None:
        if any(now >= b["endAt"] for b in player.stat_buffs):
            old_health = player.stats["maxHealth"]
            player.stat_buffs = [b for b in player.stat_buffs if now < b["endAt"]]
            self._rebuild_stats_locked(player)
            tactics.cap_resources(player, old_health)
        if player.slow_until and now >= player.slow_until:
            tactics.refresh_slow(player, now)
        player.active_effects = [e for e in player.active_effects if now < e["endAt"]]

    def _status_locked(self, source: PvPPlayer, target: PvPPlayer, ability_id: str, kind: str, duration: float) -> None:
        target.active_effects = [e for e in target.active_effects if not (e["sourceId"] == source.id and e["abilityId"] == ability_id)]
        target.active_effects.append({"sourceId": source.id, "abilityId": ability_id, "kind": kind, "endAt": time.monotonic() + duration, "duration": duration})
        self._emit_locked({"type": "status", "sourceId": source.id, "targetId": target.id, "abilityId": ability_id, "status": kind, "duration": duration})

    def _check_winner_locked(self) -> None:
        if self.match_state != "running":
            return
        if self.bg:
            now = time.monotonic()
            sides = {side for side, score in self.bg.scores.items() if score >= self.bg.goal}
            if len(sides) > 1:
                # A simultaneous finish is a draw, independent of roster order.
                sides.clear()
            elif not sides:
                # A wipe is temporary. Conceding or abandoning the last seat
                # on a side is permanent, even when it happens between waves.
                remaining = [p for p in self.players.values() if p.team and not p.spectator and not p.surrendered
                             and (p.disconnected_at is None or now - p.disconnected_at < RECONNECT_SECONDS)]
                sides = {p.team for p in remaining}
                if len(sides) > 1 and not any(not p.is_bot for p in remaining):
                    sides -= {p.team for p in self.players.values() if p.surrendered}
        else:
            sides = {p.team for p in self.players.values() if p.team and not p.spectator and not p.dead}
        if len(sides) > 1:
            return
        if self.bg:
            self.bg.finished_at = now
        self.match_state = "victory"
        self.winner = next(iter(sides), "draw")
        for p in self.players.values():
            if p.team == self.winner and not p.surrendered:
                if self.bg:
                    p.honor += 50
                p.legacy.journal.pvp_wins += 1
                self.profiles.save(p)
        if not self.bg:
            self.gates_open_at = None
        self._emit_locked({"type": "match_end", "winner": self.winner})

    @staticmethod
    def _is_enemy_locked(a: PvPPlayer, b: PvPPlayer) -> bool:
        return bool(a.team and b.team and a.team != b.team and not b.spectator)

    @staticmethod
    def _distance(a: PvPPlayer, b: PvPPlayer) -> float:
        return math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2)

    def _has_los_locked(self, a: PvPPlayer, b: PvPPlayer) -> bool:
        if self.bg:
            return not self.bg.nav.blocks(a, b)
        if self.selected_arena == "blade_ridge" and _bridge_blocks(a, b):
            return False
        if self.selected_arena == "moonwake" and moonwake.blocks(a, b):
            return False
        if a.y < 4 and b.y < 4:
            dx, dz = b.x - a.x, b.z - a.z
            length_sq = dx * dx + dz * dz
            if length_sq <= 0:
                return True
            for px, pz, radius in self.pillars:
                t = max(0, min(1, ((px - a.x) * dx + (pz - a.z) * dz) / length_sq))
                if math.hypot(a.x + dx * t - px, a.z + dz * t - pz) < radius:
                    return False
        return True

    async def snapshot(self, player_id: str | None = None, include_static: bool = True) -> dict[str, Any]:
        async with self._lock:
            return self._snapshot_locked(player_id, include_static)

    def _snapshot_locked(self, player_id: str | None = None, include_static: bool = True) -> dict[str, Any]:
        snapshot = dict(self._broadcast_locked(), you=player_id, events=combat_events(self.events, player_id, 30))
        return self._personalize_locked(snapshot, player_id, include_static)

    def _arena_elapsed(self, now: float) -> float:
        if self.bg and self.bg.finished_at is not None:
            now = self.bg.finished_at
        return max(0.0, now - self.gates_open_at) if self.gates_open_at is not None else 0.0

    def _broadcast_locked(self) -> dict[str, Any]:
        now = time.monotonic()
        return {
            "type": "pvp_state_snapshot",
            "matchState": self.match_state,
            "countdown": max(0, round((self.countdown_until or now) - now, 1)) if self.countdown_until else None,
            "preparation": math.ceil((self.gates_open_at - now) * 10) / 10 if self.gates_open_at and now < self.gates_open_at else 0,
            "winner": self.winner,
            "mode": self.mode,
            "roundNumber": self.round_number,
            "rematchVotes": sorted(self.rematch_votes),
            "elapsed": math.floor(self._arena_elapsed(now) * 100) / 100,
            "selectedArena": self.selected_arena,
            "arenaChoice": self.arena_choice,
            "maxTeamSize": self.max_team_size,
            **({"battleground": self.bg.snapshot(now, self._arena_elapsed(now))} if self.bg else {}),
            "buildPoints": BUILD_POINTS,
            "maxSpells": MAX_PVP_SPELLS,
            "players": {pid: self._player_dict_locked(p, now) for pid, p in self.players.items()},
            "groundEffects": [{**e, "remaining": max(0, round(e["expiresAt"] - now, 1))} for e in self.ground_effects],
        }

    def _personalize_locked(self, snapshot: dict, player_id: str | None, include_static: bool) -> dict:
        if self.match_state == "running":
            snapshot["endMatchVote"] = end_match.snapshot(self.players, player_id)
        snapshot["reconnectToken"] = self.players[player_id].reconnect_token if player_id in self.players else None
        viewer = self.players.get(player_id)
        if viewer:
            snapshot["legacy"] = viewer.legacy.snapshot(False)
        if self.match_state == "running" and viewer and not viewer.spectator:
            hidden = set()
            for pid, other in self.players.items():
                if not self._is_enemy_locked(viewer, other):
                    continue
                # Visibility is private. The broadcast's actor may also be sent to a different viewer.
                actor = snapshot["players"][pid] = snapshot["players"][pid].copy()
                if (self.bg and self._distance(viewer, other) > battleground.VIEW_DISTANCE) or not self._has_los_locked(viewer, other):
                    actor["occluded"] = True
                # Check the companion itself. A wolf in the open remains a
                # target even when its hunter ducks behind a pillar.
                if actor.get("summons"):
                    blocked = {s.id for s in other.battle.summons
                               if (self.bg and self._distance(viewer, s) > battleground.VIEW_DISTANCE)
                               or not self._has_los_locked(viewer, s)}
                    if blocked:
                        actor["summons"] = [s for s in actor["summons"] if s["id"] not in blocked]
                        actor["hiddenSummons"] = sorted(blocked)
                        hidden.update(blocked)
            if hidden:
                snapshot["events"] = [e for e in snapshot["events"] if e.get("summonId") not in hidden]
        if include_static:
            snapshot["attributes"] = PVP_ATTRIBUTES
            snapshot["classes"] = self.classes
            snapshot["abilities"] = self.abilities
            snapshot["arena"] = self._arena_dict()
        return snapshot

    def _player_dict_locked(self, p: PvPPlayer, now: float) -> dict[str, Any]:
        known, slots = tactics.action_bar(p, self.form_skills)
        effects = [{**e, "remaining": max(0, round(e["endAt"] - now, 1))} for e in p.active_effects] + p.bond.buffs(p.id)
        summary = dict(damage=round(p.damage_dealt, 1), healing=round(p.healing_done, 1), kills=p.kills,
                       deaths=p.deaths, revives=p.revives, taken=round(p.damage_taken, 1), biggestHit=round(p.biggest_hit, 1))
        if self.bg:
            summary.update(flagCaptures=p.flag_captures, flagReturns=p.flag_returns, honorableKills=p.honorable_kills, honor=p.honor)
            flag = self.bg.carried(p)
            if flag:
                # Derive the permanent buff from the flag's single source of truth.
                effects.append(dict(id=flag.buff, abilityId=flag.buff, sourceId=p.id, kind="buff",
                                    duration=None, remaining=None, permanent=True, stacks=1))
        return {
            "id": p.id, "name": p.name, "team": p.team, "classId": p.class_id, "ready": p.ready,
            "isBot": p.is_bot, "wins": p.wins, "surrendered": p.surrendered,
            **({"botRole": p.bot_role} if p.is_bot else {}),
            **({"randomClass": True} if p.random_class else {}),
            **({"rejoinId": p.rejoin_ticket.split(".")[0]} if p.disconnected_at is not None and p.rejoin_ticket else {}),
            "spectator": p.spectator, "disconnected": p.disconnected_at is not None, "build": p.build,
            "stats": dict(p.stats, moveSpeed=p.move_speed) if p.mounted else p.stats,
            "abilities": known, "abilitySlots": slots,
            "position": {"x": round(p.x, 2), "y": round(p.y, 2), "z": round(p.z, 2)}, "facing": round(p.facing, 2),
            "hp": round(p.hp, 1), "maxHealth": round(p.stats.get("maxHealth", 1), 1),
            "resource": round(p.resource + self._reserve_locked(p, now), 1), "maxResource": round(p.stats.get("maxResource", 100), 1),
            "resourceType": self.classes.get(p.class_id or "", {}).get("resourceType"), "dead": p.dead,
            "targetId": p.target_id, "allyTargetId": p.ally_target_id,
            **tactics.shield_snapshot(p, now),
            **tactics.execute_snapshot(self, p, now, pvp=True),
            "autoAttack": swing_state(p, now),
            "iceBlocked": p.class_id == "mage" and bool(tactics.active(p, tactics.ICE_BLOCK, now)),
            "sprinting": any(e["abilityId"] == "rogue_sprint" for e in p.active_effects),
            "cooldowns": {aid: max(0, round(end - now, 1)) for aid, end in p.cooldowns.items()},
            "globalCooldown": max(0, math.ceil((p.global_cooldown_until - now) * 10) / 10),
            "casting": None if not p.casting else {
                "abilityId": p.casting["abilityId"], "targetId": p.casting.get("targetId"),
                **({"name": p.casting["name"]} if "name" in p.casting else {}),
                "remaining": max(0, round(p.casting["endAt"] - now, 2)), "duration": p.casting["duration"]},
            "stunRemaining": round(max(0, p.stun_until - now), 3),
            "stunned": now < p.stun_until, "slowed": now < p.slow_until,
            "charging": isinstance(p.charge, Charge),
            **({"mounted": p.mounted, "mountHealth": round(p.mount_health, 1)} if self.bg else {}),
            **({"leapTime": round(p.charge.elapsed, 3)} if isinstance(p.charge, HeroicLeap) else {}),
            **motion.flight(p, now),
            **({"aiming": True} if p.look is not None else {}),
            **p.bond.snapshot(), **tactics.summons(p, now),
            "feared": now < p.fear_until,
            "stealthed": now < p.stealth_until, "form": p.shapeshift_form,
            "activeEffects": effects,
            "statsSummary": summary,
        }

    def _arena_dict(self) -> dict[str, Any]:
        pillars = [{"x": x, "z": z, "radius": r} for x, z, r in self.pillars]
        if self.selected_arena == "suncrest":
            return {"id": "suncrest", "name": "Suncrest Basin", "bounds": suncrest.BOUNDS, "pillars": []}
        if self.selected_arena == "emberfall":
            return {"id": "emberfall", "name": "Emberfall Vale", "bounds": emberfall.BOUNDS, "pillars": []}
        if self.circular_arena:
            return {
                "id": self.selected_arena,
                "name": ROUND_ARENAS[self.selected_arena],
                "radius": FFA_RADIUS,
                "pillars": pillars,
                **({"terraces": moonwake.terrain()} if self.selected_arena == "moonwake" else {}),
            }
        return {
            "id": "blade_ridge", "name": "Blade Gorge",
            "bounds": {"minX": -29, "maxX": 29, "minZ": -17, "maxZ": 17},
            "boundary": [
                {"x": round(x, 3), "z": round(z, 3)}
                for x, z in PvPGame._arena_boundary_points_locked()
            ],
            "bridge": {"x": 0, "z": 0, "width": 36, "depth": 8, "height": 5},
            "pillars": pillars,
            "ramps": [
                {"x": -7, "z": -7, "width": 4.6, "depth": RAMP_RUN, "rotation": 0}, {"x": -7, "z": 7, "width": 4.6, "depth": RAMP_RUN, "rotation": 0},
                {"x": 7, "z": -7, "width": 4.6, "depth": RAMP_RUN, "rotation": 0}, {"x": 7, "z": 7, "width": 4.6, "depth": RAMP_RUN, "rotation": 0},
            ],
        }

    async def debug_action(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        async with self._lock:
            if action == "reset_match":
                self._reset_locked()
            elif action == "add_bot":
                player = self._add_bot_locked(payload.get("team", "blue"), payload.get("classId", "warrior"), payload.get("name", "Training Bot"), bool(payload.get("ready", False)))
                return {"ok": True, "playerId": player.id}
            elif action == "start_match":
                for p in self.players.values(): p.ready = self._valid_build_locked(p)
                self._start_match_locked()
                self.gates_open_at = time.monotonic()
            elif action == "set_elapsed" and self.match_state == "running":
                self.gates_open_at = time.monotonic() - max(0, float(payload["seconds"]))
            elif action == "advance_basin" and self.match_state == "running" and isinstance(self.bg, suncrest.Battleground):
                self.bg.debug_advance(self, time.monotonic(), max(0, min(3600, float(payload["seconds"]))))
            elif action == "set_player_hp":
                player = self.players[payload["playerId"]]
                player.hp = max(0, float(payload["hp"]))
                if self.bg and player.hp <= 0:
                    self._eliminate_locked(player)
                else:
                    player.dead = player.hp <= 0
            elif action == "set_player_resource":
                player = self.players[payload["playerId"]]
                player.resource = max(0, min(float(payload["resource"]), player.stats.get("maxResource", 100)))
            elif action == "set_target":
                self._select_target_locked(self.players[payload["playerId"]], payload["targetId"])
            elif action == "cast_ability":
                self._cast_locked(self.players[payload["playerId"]], int(payload.get("slot", 1)), payload.get("groundPosition"))
            elif action == "place_player":
                p = self.players[payload["playerId"]]; p.x = float(payload.get("x", p.x)); p.y = float(payload.get("y", p.y)); p.z = float(payload.get("z", p.z))
            self._check_winner_locked()
            return {"ok": True}

    def _equip_bot_locked(self, player: PvPPlayer, hero: str, name: str | None = None) -> None:
        player.class_id = hero
        player.name = (name or f"Bot · {self.classes[hero]['name']}")[:18]
        player.ability_slots.clear()
        self._equip_kit_locked(player)
        self._preview_stats_locked(player)

    def _add_bot_locked(self, team: str, class_id: str, name: str | None, ready: bool,
                        role: str = bot_roles.BALANCED) -> PvPPlayer:
        player = self.add_player_locked()
        player.team = player.id if self.mode == "ffa" else team if team in {"blue", "red"} else "red"
        player.is_bot = True
        player.bot_role = role
        player.random_class = class_id == "random"
        if player.random_class:
            self._equip_bot_locked(player, bot_roles.roll(self.classes, role))
        else:
            self._equip_bot_locked(player, class_id if class_id in self.classes else "warrior", name)
        player.ready = ready
        self._update_countdown_locked()
        return player

    def _emit_locked(self, event: dict[str, Any]) -> None:
        self._event_seq += 1
        self.events.append({"id": self._event_seq, **event})
        self.events = self.events[-60:]


pvp_game = PvPGame(profiles)
