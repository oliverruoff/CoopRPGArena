"""Shared player profiles, including the co-op journal and arena presets."""

from __future__ import annotations

import hashlib
import json
import os
import random
import re
import sqlite3
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING

from .inputs import PVP_ACTION_SLOTS
from .tactics import permanent_factor

if TYPE_CHECKING:
    from .game import Player
    from .pvp_game import PvPPlayer

RULES = json.loads((Path(__file__).parent / "game_data" / "legacy.json").read_text())
RELICS = RULES["relics"]
TALENTS = RULES["talents"]
THRESHOLDS = RULES["talentWaves"]
PROFILE_ACTIONS = ("create_profile", "load_profile", "save_profile", "logout_profile", "select_armor", "guest_armor")
PVP_ARMOR_GOAL = 5
ARMOR_SETS = ("molten", "naxx", "pvp", "waves")


@dataclass
class Journal:
    name: str = ""
    waves: int = 0
    best: int = 0
    bosses: int = 0
    talents: list[str] = field(default_factory=list)
    feats: list[str] = field(default_factory=list)
    classes: list[str] = field(default_factory=list)
    collection: list[str] = field(default_factory=list)
    pvp_wins: int = 0
    preferences: dict | None = None  # Older journals can import their browser data once.
    armor_unlocked: dict[str, list[str]] = field(default_factory=dict)
    armor_selected: dict[str, str] = field(default_factory=dict)
    armor_wins: dict[str, int] = field(default_factory=dict)

    def __post_init__(self) -> None:
        # Retired talents (Windstep) free their point when an old profile loads.
        self.talents = [talent for talent in self.talents if talent in TALENTS]

    @property
    def points(self) -> int:
        return sum(self.waves >= n for n in THRESHOLDS)

    def unlock_armor(self, class_id: str, armor: str) -> bool:
        unlocked = self.armor_unlocked.setdefault(class_id, [])
        if armor in unlocked:
            return False
        unlocked.append(armor)
        return True

    def record_armor_win(self, class_id: str) -> None:
        self.armor_wins[class_id] = self.armor_wins.get(class_id, 0) + 1
        if self.armor_wins[class_id] >= PVP_ARMOR_GOAL:
            self.unlock_armor(class_id, "pvp")

    def armor_for(self, class_id: str | None) -> str:
        return self.armor_selected.get(class_id, "default") if class_id else "default"

    def armor_data(self) -> dict:
        return {"unlocked": self.armor_unlocked, "selected": self.armor_selected, "wins": self.armor_wins}

    def restore_armor(self, data: dict) -> None:
        self.armor_unlocked = data["unlocked"]
        self.armor_selected = data["selected"]
        self.armor_wins = data["wins"]

    def toggle(self, talent: str) -> bool:
        if talent in self.talents:
            self.talents.remove(talent)
        elif isinstance(talent, str) and talent in TALENTS and len(self.talents) < self.points:
            self.talents.append(talent)
        else:
            return False
        return True


@dataclass
class Run:
    waves: int = 0
    points: int = 0
    feats: list[str] = field(default_factory=list)
    equipped: dict | None = None
    offers: list[dict] = field(default_factory=list)


@dataclass
class Legacy:
    journal: Journal = field(default_factory=Journal)
    run: Run = field(default_factory=Run)
    digest: str | None = None
    guest_digest: str | None = None
    tag: str | None = None
    error: str = ""
    preference_revision: int = 0

    def unlock(self, feat: str) -> None:
        if feat not in self.journal.feats:
            self.journal.feats.append(feat)
            self.run.feats.append(feat)

    def _record_wave(self, player: Player, number: int, boss: bool, party_size: int) -> None:
        j = self.journal
        old_points = j.points
        j.waves += 1
        j.best = max(j.best, number)
        j.bosses += int(boss)
        if number >= 3 and player.class_id and player.class_id not in j.classes:
            j.classes.append(player.class_id)
        self.run.points += j.points - old_points
        for feat, earned in (
            ("first", True),
            ("party", party_size >= 3),
            ("boss", boss),
            ("mender", player.healing_done >= 250),
            ("slayer", player.kills >= 25),
            ("unbroken", boss and not player.dead and not player.deaths),
            ("depths", number >= 15),
            ("master", len(j.classes) >= 8),
            ("century", j.waves >= 100),
        ):
            if earned:
                self.unlock(feat)

    def clear_wave(self, player: Player, number: int, boss: bool, party_size: int, abilities: dict) -> None:
        self.run.waves += 1
        # Raids count defeated bosses for the run, but only wave mode has
        # journal progression and relic drops.
        if not player.mastery_enabled:
            return
        self._record_wave(player, number, boss, party_size)
        if number == 1 or number % 5 == 3 or boss:
            tier = min(3, 1 + number // 5)
            pool = list(RELICS)
            if self.run.equipped and self.run.equipped["tier"] == tier:
                pool.remove(self.run.equipped["id"])
            # Instant-only kits have no use for cast speed.
            if "quill" in pool and not any(abilities[aid].get("castTime") for aid in player.abilities):
                pool.remove("quill")
            self.run.offers = []
            for key in random.sample(pool, k=2):
                item = RELICS[key]
                self.run.offers.append({
                    "id": key, "offer": f"{number}:{key}", "tier": tier, "color": item["color"],
                    "name": item["name"], "label": item["label"].format(item["values"][tier - 1]),
                })

    def equip(self, player: Player, offer_id: str) -> bool:
        if not player.mastery_enabled:
            return False
        item = next((o for o in self.run.offers if o["offer"] == offer_id), None)
        if not item:
            return False
        if self.run.equipped:
            _apply_relic(player, self.run.equipped, remove=True)
        _apply_relic(player, item)
        self.run.equipped = item
        self.run.offers = []
        if item["id"] not in self.journal.collection:
            self.journal.collection.append(item["id"])
        if len(self.journal.collection) == len(RELICS):
            self.unlock("collector")
        return True

    def snapshot(self, lobby: bool) -> dict:
        j = self.journal
        result = {
            "tag": self.tag, "error": self.error, "waves": j.waves, "best": j.best,
            "bosses": j.bosses, "talents": j.talents, "points": j.points, "pvpWins": j.pvp_wins,
            "armor": {**j.armor_data(), "pvpGoal": PVP_ARMOR_GOAL},
            "runWaves": self.run.waves, "runPoints": self.run.points, "runFeats": self.run.feats,
            "equipped": self.run.equipped, "offers": self.run.offers,
        }
        if lobby:
            result.update({
                "feats": j.feats, "classes": j.classes, "collection": j.collection,
                "thresholds": THRESHOLDS,
                "choices": {k: {"name": v["name"], "label": v["label"]} for k, v in TALENTS.items()},
            })
        return result


def _apply_relic(player: Player, item: dict, remove: bool = False) -> None:
    data = RELICS[item["id"]]
    amount = data["values"][item["tier"] - 1] / (100 if data.get("percent") else 1)
    for stat in data["stats"]:
        # Cast speed upgrades multiply. Other relic stats grow additively,
        # including the active stance and temporary buffs.
        if data.get("multiply"):
            player.stats[stat] *= (1 + amount) ** (-1 if remove else 1)
        else:
            delta = amount * permanent_factor(player, stat)
            player.stats[stat] += -delta if remove else delta


def rebuild_lobby_stats(player: Player) -> None:
    player.stats = dict(player.base_stats)
    if not player.stats:
        return
    talents = player.legacy.journal.talents if player.mastery_enabled else []
    bonuses = [TALENTS[t] for t in talents] + player.lobby_upgrades
    for bonus in bonuses:
        stat, value = bonus["stat"], bonus["value"]
        previous = player.stats.get(stat, 0)
        player.stats[stat] = previous * value if bonus["mode"] == "mult" else previous + value


def _valid_preset(preset: dict) -> bool:
    if not isinstance(preset, dict) or preset.keys() != {"name", "build", "abilitySlots"}:
        return False
    name, build, slots = preset["name"], preset["build"], preset["abilitySlots"]
    return (
        isinstance(name, str) and 0 < len(name) <= 32 and bool(name.strip())
        and isinstance(build, list) and 1 <= len(build) <= 10
        and all(isinstance(c, str) and re.fullmatch(r"(spell|stat):[a-z0-9_]{1,64}", c) for c in build)
        and isinstance(slots, dict) and len(slots) <= 6
        and all(re.fullmatch(r"[a-z0-9_]{1,64}", key) and type(n) is int and 1 <= n <= PVP_ACTION_SLOTS
                for key, n in slots.items())
    )


def valid_preferences(data: dict, classes: dict) -> bool:
    """Only browser preferences are importable. Combat validates presets again on use."""
    if not isinstance(data, dict) or data.keys() != {"settings", "builds"}:
        return False
    settings, builds = data["settings"], data["builds"]
    if not isinstance(settings, dict) or not isinstance(builds, dict) or not builds.keys() <= classes.keys():
        return False
    for key, value in settings.items():
        if key in ("master", "music", "effects", "voice", "scale"):
            if type(value) not in (int, float) or not (55 if key == "scale" else 0) <= value <= 100:
                return False
        elif key not in ("shadows", "lighting", "adaptive", "shake", "arcHud", "autoWalk",
                          "world", "gear", "runes", "motion", "performanceMeter") or type(value) is not bool:
            return False
    for presets in builds.values():
        if not isinstance(presets, list) or len(presets) > 100 or not all(map(_valid_preset, presets)):
            return False
    return len(json.dumps(data)) <= 256 * 1024


class ProfileStore:
    """Lazy SQLite storage for profiles and anonymous guest armor collections."""

    def __init__(self) -> None:
        default = ":memory:" if os.getenv("GAME_TEST_MODE", "").lower() == "true" else str(
            Path(__file__).resolve().parents[1] / "var" / "profiles.sqlite3"
        )
        self.path = os.getenv("GAME_PROFILE_DB", default)
        self._db: sqlite3.Connection | None = None
        self.rosters: list[dict] = []

    def db(self) -> sqlite3.Connection:
        if self._db is None:
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(self.path, timeout=0.05)
            conn.execute("CREATE TABLE IF NOT EXISTS profiles(digest TEXT PRIMARY KEY, journal TEXT NOT NULL)")
            conn.execute("CREATE TABLE IF NOT EXISTS guest_armor(digest TEXT PRIMARY KEY, armor TEXT NOT NULL)")
            self._db = conn
        return self._db

    def _restore_guest_armor(self, legacy: Legacy, key: object) -> None:
        if legacy.digest or legacy.guest_digest or not isinstance(key, str) or not re.fullmatch(r"[a-f0-9]{48}", key):
            return
        digest = hashlib.sha256(key.encode()).hexdigest()
        try:
            row = self.db().execute("SELECT armor FROM guest_armor WHERE digest=?", (digest,)).fetchone()
            if row:
                legacy.journal.restore_armor(json.loads(row[0]))
        except (sqlite3.Error, OSError, ValueError, TypeError, KeyError):
            legacy.error = "Could not load guest armor. Try again."
            return
        legacy.guest_digest = digest

    def save_armor(self, player: Player | PvPPlayer) -> None:
        legacy = player.legacy
        if legacy.digest:
            self.save(player)
            return
        if not legacy.guest_digest:
            return
        data = json.dumps(legacy.journal.armor_data())
        try:
            with self.db() as db:
                db.execute("INSERT OR REPLACE INTO guest_armor VALUES (?,?)", (legacy.guest_digest, data))
        except (sqlite3.Error, OSError):
            legacy.error = "Could not save guest armor."
            return
        # Two modes can be open at once. Keep the second tab from overwriting
        # a newly earned set, without sharing mutable state with future profiles.
        for roster in self.rosters:
            for other in roster.values():
                if other is not player and other.legacy.guest_digest == legacy.guest_digest:
                    other.legacy.journal.restore_armor(json.loads(data))

    def update_preferences(self, player: Player | PvPPlayer, data: dict, classes: dict) -> None:
        legacy = player.legacy
        if not legacy.digest:
            return
        if not valid_preferences(data, classes):
            legacy.error = "Could not sync settings or builds. Check your saved builds."
            # Return the last accepted data so an invalid edit cannot poison later saves.
            legacy.preference_revision += 1
            return
        legacy.journal.preferences = data
        self.save(player)

    def handle(self, player: Player | PvPPlayer, msg: dict, classes: dict, default_name: str, *, in_lobby: bool) -> bool:
        """Return true only when the lobby needs to refresh the player's identity."""
        legacy = player.legacy
        action = msg["type"]
        if action == "guest_armor":
            if not player.is_bot:
                self._restore_guest_armor(legacy, msg.get("key"))
            return False
        if action == "select_armor":
            if not in_lobby or player.is_bot or player.spectator or player.disconnected_at is not None:
                return False
            class_id, armor = msg.get("classId"), msg.get("armorSet")
            if not isinstance(class_id, str) or class_id not in classes:
                return False
            unlocked = legacy.journal.armor_unlocked.get(class_id, ())
            if armor == "default" or (armor in ARMOR_SETS and armor in unlocked):
                legacy.journal.armor_selected[class_id] = armor
                self.save_armor(player)
            # Appearance changes never rebuild stats, builds or readiness.
            return False
        if action == "logout_profile" and not in_lobby:
            return False
        if action in ("save_profile", "logout_profile"):
            if not legacy.digest:
                return False
            self.save(player)
            if action == "save_profile" or legacy.error:
                return False
            player.legacy = Legacy()
            player.name = default_name
            return True
        if action not in ("create_profile", "load_profile") or legacy.digest:
            return False
        key, create = msg.get("key"), action == "create_profile"
        # The eight-character public tag lets the client associate an acknowledgement
        # with its own local key. The 192-bit secret never appears in a snapshot.
        if not isinstance(key, str) or not re.fullmatch(r"[a-f0-9]{8}-[a-f0-9]{48}", key):
            legacy.error = "Check your recovery key."
            return False
        digest = hashlib.sha256(key.encode()).hexdigest()
        if any(other.legacy.digest == digest for roster in self.rosters for other in roster.values()):
            legacy.error = "This profile is playing in another tab. Close it and try again."
            return False
        try:
            with self.db() as db:
                if create:
                    data = msg.get("preferences")
                    if data is not None and not valid_preferences(data, classes):
                        legacy.error = "Could not import browser data. Check your saved builds."
                        return False
                    legacy.journal.preferences = data
                    legacy.journal.name = player.name
                    db.execute("INSERT INTO profiles VALUES (?,?)", (digest, json.dumps(asdict(legacy.journal))))
                else:
                    row = db.execute("SELECT journal FROM profiles WHERE digest=?", (digest,)).fetchone()
                    if not row:
                        legacy.error = "No profile found on this server. Check your recovery key."
                        return False
                    legacy.journal = Journal(**json.loads(row[0]))
                    player.name = legacy.journal.name or player.name
        except sqlite3.IntegrityError:
            legacy.error = "This profile already exists. Restore it using its recovery key."
            return False
        except (sqlite3.Error, OSError, ValueError, TypeError):
            legacy.error = "Could not open the profile. Try again."
            return False
        legacy.guest_digest = None
        legacy.digest, legacy.tag, legacy.error = digest, key[:8], ""
        # A mid-match sign-in changes the profile, never combat stats or readiness.
        return in_lobby

    def save(self, player: Player | PvPPlayer) -> None:
        legacy = player.legacy
        if not legacy.digest:
            return
        legacy.journal.name = player.name
        try:
            with self.db() as db:
                db.execute("UPDATE profiles SET journal=? WHERE digest=?",
                           (json.dumps(asdict(legacy.journal)), legacy.digest))
            legacy.error = ""
        except (sqlite3.Error, OSError):
            # A locked volume must never terminate combat for everyone.
            legacy.error = "Progress is in memory only. Save again before leaving."


# All game modes run on one event loop. Share both the SQLite connection
# (also in memory during tests) and the check for an already active player.
profiles = ProfileStore()
