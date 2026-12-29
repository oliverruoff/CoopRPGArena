"""Co-op progression. Only the player's journal survives a new run."""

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

from .tactics import stat_factor

if TYPE_CHECKING:
    from .game import Player

RULES = json.loads((Path(__file__).parent / "game_data" / "legacy.json").read_text())
RELICS = RULES["relics"]
TALENTS = RULES["talents"]
THRESHOLDS = RULES["talentWaves"]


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

    @property
    def points(self) -> int:
        return sum(self.waves >= n for n in THRESHOLDS)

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
    tag: str | None = None
    error: str = ""

    def unlock(self, feat: str) -> None:
        if feat not in self.journal.feats:
            self.journal.feats.append(feat)
            self.run.feats.append(feat)

    def clear_wave(self, player: Player, number: int, boss: bool, party_size: int, abilities: dict) -> None:
        j = self.journal
        old_points = j.points
        j.waves += 1
        j.best = max(j.best, number)
        j.bosses += int(boss)
        if number >= 3 and player.class_id and player.class_id not in j.classes:
            j.classes.append(player.class_id)
        self.run.waves += 1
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
            "bosses": j.bosses, "talents": j.talents, "points": j.points,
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
        # with armor and auto damage additionally scaled by the druid's form.
        if data.get("multiply"):
            player.stats[stat] *= (1 + amount) ** (-1 if remove else 1)
        else:
            delta = amount * player.shapeshift_multipliers.get(stat, 1) * stat_factor(player, stat)
            player.stats[stat] += -delta if remove else delta


def rebuild_lobby_stats(player: Player) -> None:
    player.stats = dict(player.base_stats)
    if not player.stats:
        return
    bonuses = [TALENTS[t] for t in player.legacy.journal.talents] + player.lobby_upgrades
    for bonus in bonuses:
        stat, value = bonus["stat"], bonus["value"]
        previous = player.stats.get(stat, 0)
        player.stats[stat] = previous * value if bonus["mode"] == "mult" else previous + value


class ProfileStore:
    """Lazy SQLite storage. No login, disk access or profile required for guests."""

    def __init__(self) -> None:
        default = ":memory:" if os.getenv("GAME_TEST_MODE", "").lower() == "true" else str(
            Path(__file__).resolve().parents[1] / "var" / "profiles.sqlite3"
        )
        self.path = os.getenv("GAME_PROFILE_DB", default)
        self._db: sqlite3.Connection | None = None

    def db(self) -> sqlite3.Connection:
        if self._db is None:
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(self.path, timeout=0.05)
            conn.execute("CREATE TABLE IF NOT EXISTS profiles(digest TEXT PRIMARY KEY, journal TEXT NOT NULL)")
            self._db = conn
        return self._db

    def authenticate(self, player: Player, key: str, create: bool, players: list[Player]) -> bool:
        legacy = player.legacy
        if legacy.digest:
            return False
        # The eight-character public tag lets the client associate an acknowledgement
        # with its own local key. The 192-bit secret never appears in a snapshot.
        if not isinstance(key, str) or not re.fullmatch(r"[a-f0-9]{8}-[a-f0-9]{48}", key):
            legacy.error = "Check your recovery key."
            return False
        digest = hashlib.sha256(key.encode()).hexdigest()
        if any(other.legacy.digest == digest for other in players):
            legacy.error = "This profile is playing in another tab. Close it and try again."
            return False
        try:
            with self.db() as db:
                if create:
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
        legacy.digest, legacy.tag, legacy.error = digest, key[:8], ""
        return True

    def save(self, player: Player) -> None:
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
