"""One ten-point talent budget and hotkey format for raids and PvP."""
from __future__ import annotations

from typing import TYPE_CHECKING, Any

from . import bot_roles, combat_stats, tactics
from .inputs import PVP_ACTION_SLOTS

if TYPE_CHECKING:
    from .game import Player
    from .pvp_game import PvPPlayer

    Hero = Player | PvPPlayer

BUILD_ACTIONS = ("select_class", "select_role", "toggle_build", "load_build", "refund_stat", "reset_build", "quick_build")
BUILD_POINTS = 10
MAX_PVP_SPELLS = 6

PVP_ATTRIBUTES: dict[str, dict[str, Any]] = {
    "max_health": {"name": "Max Health", "stat": "maxHealth", "mode": "mult", "value": 1.08},
    "max_resource": {"name": "Max Resource", "stat": "maxResource", "mode": "mult", "value": 1.08},
    "attack_power": {"name": "Attack Power", "stat": "attackPower", "mode": "mult", "value": 1.08},
    "spell_power": {"name": "Spell Power", "stat": "spellPower", "mode": "mult", "value": 1.08},
    "armor": {"name": "Armor", "stat": "armor", "mode": "mult", "value": 1.10},
    "crit": {"name": "Critical Strike", "stat": "critChance", "mode": "add", "value": 0.02},
    "resource_regen": {"name": "Resource Regeneration", "stat": "resourceRegen", "mode": "mult", "value": 1.12},
    "resource_cost": {"name": "Resource Efficiency", "stat": "resourceCostMultiplier", "mode": "mult", "value": 0.96},
    "cooldown": {"name": "Cooldown Reduction", "stat": "cooldownReduction", "mode": "add", "value": 0.025},
    "cast_speed": {"name": "Cast Speed", "stat": "castSpeed", "mode": "mult", "value": 1.035},
}

# Six spells in hotkey order plus four attributes. Recommendations always use
# the same ten-point budget as manual builds and can be edited afterwards.
PVP_KITS = {
    "deathknight": ("rune_strike death_grip blood_presence plague_presence frost_presence howling_blast", "attack_power armor max_health crit"),
    "warlock": ("shadow_bolt corruption fear summon_imp immolate soul_harvest", "spell_power cast_speed max_health resource_regen"),
    "warrior": ("strike charge concussive_slam thunder_clap shield_wall execute", "attack_power armor max_health crit"),
    "hunter": ("quick_shot power_shot explosive_shot snare_trap disengage arrow_barrage", "attack_power max_health crit resource_regen"),
    "priest": ("smite shadow_word_pain heal renew barrier holy_nova", "spell_power max_resource armor max_health"),
    "mage": ("fireball frostbolt frost_nova blink meteor ice_block", "spell_power cast_speed max_health resource_regen"),
    "rogue": ("backstep kidney_shot poisoned_blades eviscerate vanish sprint", "attack_power max_health crit resource_regen"),
    "druid": ("moonfire rejuvenation starfall cat_form rake wild_growth", "spell_power max_health attack_power resource_regen"),
    "shaman": ("lightning_bolt frost_shock riptide searing_totem healing_stream_totem thunderstorm", "spell_power armor resource_regen max_health"),
    "paladin": ("judgement hammer_of_justice flash_of_light divine_storm divine_shield consecration", "attack_power spell_power armor max_health"),
}


class BuildRules:
    def _edit_build_locked(self, player: Hero, msg: dict[str, Any]) -> None:
        if self.match_state != "lobby" or player.spectator:
            return
        typ = msg.get("type")
        if typ == "toggle_build":
            return self._toggle_build_locked(player, str(msg.get("choice", "")))
        if typ == "load_build":
            return self._load_build_locked(player, msg)
        if typ == "select_role":
            if not combat_stats.choose_role(player, msg.get("combatRole")):
                return
        elif typ == "refund_stat":
            choice = str(msg.get("choice", ""))
            if not choice.startswith("stat:") or choice not in player.build:
                return
            player.build.remove(choice)
        else:
            if typ == "select_class":
                class_id = msg.get("classId")
                if not isinstance(class_id, str) or class_id not in self.classes or class_id == player.class_id:
                    return
                combat_stats.equip(player, class_id, msg.get("combatRole"))
            player.build.clear()
            player.abilities.clear()
            player.ability_slots.clear()
            if typ == "quick_build" and player.class_id:
                self._equip_kit_locked(player)
        player.ready = False
        self._preview_stats_locked(player)
        self._update_countdown_locked()

    def _valid_build_locked(self, player: Hero) -> bool:
        return (player.class_id in self.classes and len(player.build) == BUILD_POINTS
                and all(self._choice_available_locked(player, choice) for choice in player.build)
                and sum(choice.startswith("spell:") for choice in player.build) <= MAX_PVP_SPELLS)

    def _equip_kit_locked(self, player: Hero) -> None:
        role = "tank" if player.combat_role == "tank" else player.bot_role
        kits = bot_roles.KITS[role] if role != bot_roles.BALANCED else PVP_KITS
        spells, stats = (bot_roles.druid_kit(player) if player.is_bot and player.class_id == "druid"
                         else kits[player.class_id])
        player.build = [f"spell:{player.class_id}_{ability}" for ability in spells.split()]
        player.build.extend(f"stat:{stat}" for stat in stats.split())
        self._sync_loadout_locked(player)

    @staticmethod
    def _sync_loadout_locked(player: Hero) -> None:
        # Reserve existing bindings first, including deliberate gaps in the bar.
        player.abilities = [choice[6:] for choice in player.build if choice.startswith("spell:")]
        slots = {key: slot for key, slot in player.ability_slots.items() if key in player.abilities}
        free = (n for n in range(1, PVP_ACTION_SLOTS + 1) if n not in slots.values())
        for key in player.abilities:
            if key not in slots:
                slots[key] = next(free)
        player.ability_slots = slots

    def _set_ability_slot_locked(self, player: Hero, ability_id: str | None, slot: int) -> None:
        if ability_id and ability_id == self.form_skills.get(player.shapeshift_form):
            ability_id = tactics.form_binding(player)
        if not ability_id or ability_id not in player.abilities or not 1 <= slot <= PVP_ACTION_SLOTS:
            return
        current_slot = player.ability_slots.get(ability_id)
        if current_slot is None or current_slot == slot:
            return
        other_ability_id = next((known_id for known_id, assigned_slot in player.ability_slots.items() if known_id != ability_id and assigned_slot == slot), None)
        player.ability_slots[ability_id] = slot
        if other_ability_id:
            player.ability_slots[other_ability_id] = current_slot

    def _choice_available_locked(self, player: Hero, choice: str) -> bool:
        if not player.class_id or not isinstance(choice, str):
            return False
        if choice.startswith("spell:"):
            spell = self.abilities.get(choice[6:], {})
            return spell.get("classId") == player.class_id and not spell.get("formSkill")
        upgrade = PVP_ATTRIBUTES.get(choice[5:]) if choice.startswith("stat:") else None
        if not upgrade or (player.class_id == "rogue" and upgrade["stat"] == "maxResource"):
            return False
        return upgrade["mode"] != "mult" or bool(self.classes[player.class_id]["baseStats"].get(upgrade["stat"]))

    def _load_build_locked(self, player: Hero, msg: dict[str, Any]) -> None:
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

    def _toggle_build_locked(self, player: Hero, choice: str) -> None:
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

    def _preview_stats_locked(self, player: Hero) -> None:
        if not player.class_id:
            player.stats = {}
            return
        base = combat_stats.equipped_stats(player, self.classes[player.class_id])
        stats = dict(base)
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
