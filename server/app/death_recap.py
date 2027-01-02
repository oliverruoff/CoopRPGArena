"""Private incoming damage for the current life, independent of the shared event log."""
from collections import deque
from dataclasses import dataclass, field


WINDOW = 5.0

# These hazards and basic attacks have no spell-book entry.
ATTACK_NAMES = {
    "enemy_swing": "Cleave", "enemy_volley": "Piercing Shot", "enemy_bolt": "Spellbolt",
    "enemy_pierce": "Impale", "enemy_quake": "Earthshatter", "enemy_small_meteor": "Meteor",
    "boss_fault": "Sundering Fist", "boss_fork": "Forked Lightning",
    "arena_lava": "Lava fissure", "arena_tide": "Breaking wave", "arena_vines": "Thorn rush",
    "arena_eruption": "Volcanic vents", "arena_fault": "Fault lines", "arena_tempest": "Stormcall",
    "arena_skyfire": "Skyfire", "arena_volcano": "Molten pool", "arena_sundering": "Magma rift",
    "mc_reflected": "Reflected Spell", "mc_pyro_burn": "Pyroblast",
}
PETS = {
    "hunter_call_wolf": "Wolf", "shaman_spirit_wolves": "Spirit Wolf", "mage_mirror_image": "Mirror Image",
    "deathknight_army_of_the_dead": "Ghoul", "warlock_summon_imp": "Imp",
    "warlock_summon_warden": "Warden", "warlock_summon_succubus": "Succubus",
    "shaman_searing_totem": "Searing Totem",
}


def attack_name(game, key):
    attack = game.abilities.get(key) or getattr(game, "enemy_attacks", {}).get(key)
    if attack and attack.get("name"):
        return attack["name"]
    if key in ATTACK_NAMES:
        return ATTACK_NAMES[key]
    for prefix in ("boss_", "enemy_", "arena_", "mc_", "nx_"):
        key = key.removeprefix(prefix)
    return key.replace("_", " ").title()


@dataclass
class DeathRecap:
    recent: deque[tuple[float, dict]] = field(default_factory=deque)
    frozen: list[dict] | None = None

    def clear(self):
        self.recent.clear()
        self.frozen = None

    def record(self, game, amount, source_id, ability_id, school, now, *, lethal, source_name=None):
        if amount <= 0 or self.frozen is not None:
            return
        while self.recent and self.recent[0][0] < now - WINDOW:
            self.recent.popleft()
        # Capture names on impact. The attacker may despawn or leave before the victim dies.
        ability_id = ability_id or "auto_attack"
        source = game.players.get(source_id) or getattr(game, "enemies", {}).get(source_id)
        name = source_name or getattr(source, "name", None) or "Environment"
        if pet := PETS.get(ability_id):
            name = f"{pet} ({name})"
        hit = dict(sourceId=source_id or "environment", sourceName=name, abilityId=ability_id,
                   abilityName=attack_name(game, ability_id), school=school, amount=round(amount, 1),
                   killingBlow=lethal)
        self.recent.append((now, hit))
        if lethal:
            self.frozen = [dict(hit, secondsAgo=round(max(0, now - at), 3)) for at, hit in self.recent]
            self.recent.clear()
