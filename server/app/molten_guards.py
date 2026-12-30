"""Molten Core patrols, linked packs and boss attendants.

The numeric IDs match the supplied Molten-Core catalog. Coordinates in the
pack notes are percent from the left/top of its map, not arena coordinates.
"""
from __future__ import annotations

import math
import random

from . import tactics
from .game import Enemy, Player


PROTECTOR, FLAMEWAKER, FIRESWORN = "mc_12119", "mc_11661", "mc_12099"
PRIEST, RAGER, HEALER, ELITE, SON = "mc_11662", "mc_11672", "mc_11663", "mc_11664", "mc_12143"
GIANT, DESTROYER, HOUND, ANCIENT, IMP = "mc_11658", "mc_11659", "mc_11671", "mc_11673", "mc_11669"
WALKER, FLAMEGUARD, FIRELORD, SPAWN = "mc_11666", "mc_11667", "mc_11668", "mc_12265"
ANNIHILATOR, ELEMENTAL, REAVER, SURGER = "mc_11665", "mc_12076", "mc_12100", "mc_12101"

COMPANIONS = {
    "mc_12118": (PROTECTOR,) * 2,
    "mc_11982": (),
    "mc_12259": (FLAMEWAKER,) * 2,
    "mc_12057": (FIRESWORN,) * 8,
    "mc_12056": (),
    "mc_12264": (),
    "mc_12098": (PRIEST,) * 4,
    "mc_11988": (RAGER,) * 2,
    "mc_12018": (ELITE, HEALER) * 4,
    "mc_11502": (SON,) * 8,
}

# Condense repeated patrols on each approach into pulls for a small party.
# Lava packs come in two formations. Lava Spawn only enter through a Firelord.
_HOUNDS = (HOUND,) * 5
_BRIDGE = (IMP, IMP, SURGER, IMP, IMP)
_REAVERS = (WALKER, FLAMEGUARD, REAVER)
_ELEMENTALS = (WALKER, FLAMEGUARD, ELEMENTAL, ELEMENTAL)
PACKS = (
    ((GIANT, GIANT), _BRIDGE, _HOUNDS),                    # Entrance, imp bridge, Lucifron (67, 33)
    (_HOUNDS, _HOUNDS),                                     # Magmadar Cavern (66-71, 22-27)
    ((GIANT, DESTROYER), (FIRELORD, ANNIHILATOR)),          # Gehennas (35, 53)
    ((DESTROYER, DESTROYER), (ANCIENT, ANNIHILATOR)),      # Garr (29-35, 64-74)
    (_REAVERS, _ELEMENTALS, (ANCIENT,)),                    # Geddon's loop (54-58, 74-87)
    (_ELEMENTALS, (ANCIENT,), _REAVERS),                    # Shazzrah's side (49-53, 77-87)
    ((FIRELORD, ANNIHILATOR), _ELEMENTALS, (ANCIENT, SURGER)),  # Sulfuron (77-84, 76-84)
    (_ELEMENTALS, (FIRELORD, ANNIHILATOR), (ANCIENT,)),    # Golemagg (67-71, 53-67)
    (_ELEMENTALS, (FIRELORD, ANCIENT), (SURGER,)),          # Executus (75-87, 65-74)
    (_REAVERS, _BRIDGE),                                    # Return to the bridge above the lair (55-60, 40-49)
)


def _guard(name, health, damage, interval, reach, speed, armor, resist, basic="enemy_swing", special=None):
    return dict(name=name, maxHealth=health, damage=damage, attackInterval=interval, attackRange=reach,
                moveSpeed=speed, armor=armor, resistance=resist, basic=basic, special=special, xp=0)


# Base values before party size, room progression and raid damage scaling.
GUARDS = {
    GIANT: _guard("Molten Giant", 95, 14, 2.8, 2.7, 3.1, 16, 5, special="mc_knockback"),
    DESTROYER: _guard("Molten Destroyer", 140, 18, 2.9, 2.8, 3, 21, 8, special="mc_trample"),
    HOUND: _guard("Core Hound", 31, 6, 2.7, 2, 4.3, 4, 6, "mc_breath"),
    ANCIENT: _guard("Ancient Core Hound", 212, 19, 2.6, 2.6, 4, 12, 12, "mc_breath", "mc_stomp"),
    IMP: _guard("Flame Imp", 25, 6, 2.5, 1.6, 4.4, 2, 6, "mc_firebolt"),
    WALKER: _guard("Firewalker", 80, 14, 2.8, 10, 3.3, 4, 16, "mc_firebolt", "mc_fire_vulnerability"),
    FLAMEGUARD: _guard("Flameguard", 92, 12, 2.6, 2.5, 3.5, 10, 14, "mc_melt_armor"),
    FIRELORD: _guard("Firelord", 119, 13, 3.1, 10, 3.5, 6, 17, "mc_ignite"),
    SPAWN: _guard("Lava Spawn", 36, 7, 2.6, 2.2, 3.8, 2, 10, "mc_firebolt"),
    ANNIHILATOR: _guard("Lava Annihilator", 117, 15, 2.5, 2.4, 3.6, 15, 5, special="mc_annihilate"),
    ELEMENTAL: _guard("Lava Elemental", 87, 12, 2.9, 2.2, 3.2, 11, 6, special="mc_lava_blast"),
    REAVER: _guard("Lava Reaver", 134, 17, 2.7, 2.7, 3.2, 17, 7, "mc_cleave"),
    SURGER: _guard("Lava Surger", 107, 13, 2.7, 2.3, 3.5, 10, 8, special="mc_surge"),
    PROTECTOR: _guard("Flamewaker Protector", 82, 10, 2.8, 2.4, 3.6, 10, 7, "mc_cleave", "mc_dominate_mind"),
    FLAMEWAKER: _guard("Flamewaker", 95, 12, 2.7, 2.4, 3.6, 11, 7, special="mc_fist"),
    FIRESWORN: _guard("Firesworn", 52, 7, 3.2, 2, 3.4, 9, 8),
    PRIEST: _guard("Flamewaker Priest", 99, 10, 2.9, 9, 3.4, 6, 14, "mc_firebolt", "mc_dark_mending"),
    RAGER: _guard("Core Rager", 140, 15, 2.7, 2.4, 3.9, 11, 9, "mc_breath"),
    HEALER: _guard("Flamewaker Healer", 77, 8, 3, 10, 3.3, 5, 13, "mc_firebolt", "mc_mend"),
    ELITE: _guard("Flamewaker Elite", 117, 11, 2.8, 2.6, 3.5, 15, 7, "mc_cleave"),
    SON: _guard("Son of Flame", 67, 10, 2.7, 2.1, 3.7, 5, 13, "mc_firebolt"),
}
GUARD_HINTS = {
    GIANT: "Separate the pair. Brace for knockback and kill the Giant before the Destroyer.",
    DESTROYER: "Keep it away from the party. Step outside Trample before the stomp lands.",
    HOUND: "Turn all five away. Kill them within 10 seconds of the first death or the fallen hounds rise.",
    ANCIENT: "Stay behind the hound to avoid its fiery breath. Back out before the stunning stomp.",
    IMP: "Group the imps for area damage. Finish the swarm quickly or the fallen imps return.",
    WALKER: "Kill the Firewalker first. Dispel Fire Vulnerability before the next fire hit.",
    FLAMEGUARD: "Face it away from allies. Its fiery cone melts armor. Kill it after the Firewalker.",
    FIRELORD: "Dispel Ignite. Switch to each new Lava Spawn before it splits.",
    SPAWN: "Kill it within 9 seconds. Gather the copies for area damage if it splits.",
    ANNIHILATOR: "It charges a random hero. Move out of its path or banish it.",
    ELEMENTAL: "Banish it or stand behind it. Lava Blast stuns and sets its victims on fire.",
    REAVER: "Banish it while killing the fire pair. Avoid Cleave by standing behind it.",
    SURGER: "Spread out. Sidestep its charge to avoid being knocked back along the lane.",
    PROTECTOR: "Dispel Dominate Mind immediately. Attack from behind to avoid Cleave.",
    FLAMEWAKER: "Stay clear of the stunning Fist of Ragnaros. Kill both guards before Gehennas.",
    FIRESWORN: "Banish loose guards. Separate the rest and back away before each death explosion.",
    PRIEST: "Separate the priests from Sulfuron and each other. Interrupt Dark Mending.",
    RAGER: "Tank it away from Golemagg to remove its damage and speed bonus. Focus the boss.",
    HEALER: "Polymorph healers away from area damage. Interrupt them if they break free.",
    ELITE: "Pull each elite away from the healers. Stand behind it and watch for magic reflection.",
    SON: "Root the Sons and keep them over 4 m from casters to avoid their mana drain.",
}


def _attack(name, hint, shape, radius, windup, school="fire", **kwargs):
    return dict(name=name, hint=hint, shape=shape, radius=radius, windup=windup, school=school, **kwargs)


GUARD_ATTACKS = {
    "mc_knockback": _attack("Knock Away", "Step behind the Giant", "cone", 4.8, 1.6, "physical",
                            halfAngle=.78, range=4, cooldown=8, power=1.35),
    "mc_trample": _attack("Trample", "Leave the stomp", "self", 5.3, 1.8, "physical",
                          range=4.5, cooldown=8, power=1.5),
    "mc_breath": _attack("Flame Breath", "Get behind the hound", "cone", 6, 1.4, halfAngle=.6, power=1.2),
    "mc_stomp": _attack("Ground Stomp", "Back out to avoid a stun", "self", 5.5, 1.9, "physical",
                        range=4.5, cooldown=10, power=1.3),
    "mc_firebolt": _attack("Firebolt", "Move out of the embers", "target", 1.65, 1.25),
    "mc_fire_vulnerability": _attack("Fire Vulnerability", "Avoid the mark or dispel it", "target", 3, 1.6,
                                     range=14, cooldown=9, power=.8),
    "mc_melt_armor": _attack("Melt Armor", "Stay out of the flames", "cone", 5.5, 1.4, halfAngle=.7),
    "mc_ignite": _attack("Ignite", "Dispel the burn", "target", 2.1, 1.45),
    "mc_annihilate": _attack("Annihilator Charge", "Step off the line", "line", 1.35, 1.5, "physical",
                             range=17, cooldown=7, type="enemy_charge", power=1.35),
    "mc_lava_blast": _attack("Lava Blast", "Move behind the elemental", "cone", 6.5, 1.7,
                             halfAngle=.72, range=5.5, cooldown=9, power=1.15),
    "mc_cleave": _attack("Cleave", "Stay behind the blade", "cone", 4.3, 1.25, "physical", halfAngle=1.05),
    "mc_surge": _attack("Surge", "Clear the knockback lane", "line", 1.6, 1.55, "physical",
                        range=19, cooldown=8, type="enemy_charge", power=1.5),
    "mc_dominate_mind": _attack("Dominate Mind", "Interrupt or dispel", "target", 1.9, 2.2, "shadow",
                                range=14, cooldown=13, power=.65),
    "mc_fist": _attack("Fist of Ragnaros", "Run out before the stun", "self", 5, 1.8, range=4, cooldown=10),
    "mc_eruption": _attack("Eruption", "Leave the fallen Firesworn", "target", 4, 2.0, power=3.0),
    "mc_dark_mending": dict(name="Dark Mending", hint="Interrupt the priest", school="shadow",
                            shape="heal", amount=56, range=8, windup=3.2, cooldown=11),
    "mc_mend": dict(name="Greater Heal", hint="Interrupt the healer", school="holy",
                    shape="heal", amount=51, range=10, windup=3.5, cooldown=12),
}
GUARD_DISPELS = {"mc_dominate_mind", "mc_ignite", "mc_lava_blast", "mc_fire_vulnerability", "mc_melt_armor"}
_CONTROL = {"mc_dominate_mind": 3, "mc_stomp": 1.2, "mc_fist": 1.5, "mc_lava_blast": .9}
_BONDS = {RAGER: ("mc_11988", "mc_magma_bond"), PRIEST: ("mc_12098", "mc_inspire")}
BOND_RANGE = 6
SPLIT_TIME = 9


class MoltenGuards:
    """Hooks for the raid controller. Each pull has its own resurrection clock."""

    def _reset_guards_locked(self) -> None:
        self._fallen: list[tuple[float, float]] = []
        self._revive_at = 0.
        self._imps_returned = False

    def _resume_guards_locked(self, pause: float) -> None:
        if self._revive_at:
            self._revive_at += pause
        # RaidGame already pauses special_attack_at. Keep the corresponding
        # visible countdowns aligned with both server timers on reconnect.
        for enemy in self.enemies.values():
            for effect in enemy.active_effects:
                if effect["abilityId"] in ("mc_rekindle", "mc_split"):
                    effect["startedAt"] += pause
                    effect["endAt"] += pause

    def _guard_death_locked(self, enemy: Enemy, now: float) -> None:
        if enemy.type == FIRESWORN and len(self.enemies) > 1:
            # The caster disappears on death. Keep the delayed warning but
            # exclude the other Firesworn and Garr from environmental damage.
            self._warn_locked("arena", "mc_eruption", [dict(x=enemy.x, z=enemy.z)], enemy.damage, now)
            self.ground_effects[-1]["_hit"].update(self.enemies)
        if enemy.type not in (HOUND, IMP) or (enemy.type == IMP and self._imps_returned):
            return
        survivors = [e for e in self.enemies.values() if e.type == enemy.type and e.id != enemy.id]
        if not survivors:
            # An unrelated patrolling Surger cannot revive an entire imp pack.
            self._fallen.clear()
            self._revive_at = 0.
            return
        if not self._fallen:
            duration = 10 if enemy.type == HOUND else 7
            self._revive_at = now + duration
            for guard in survivors:
                self._upsert_active_effect_locked(guard, guard.id, "mc_rekindle", "buff", duration, now)
        self._fallen.append((enemy.x, enemy.z))

    def _revive_pack_locked(self, now: float) -> None:
        survivor = next((e for e in self.enemies.values() if e.type in (HOUND, IMP)), None)
        if survivor:
            self._imps_returned = survivor.type == IMP
            for x, z in self._fallen:
                risen = self._spawn_locked(survivor.type, x, z, now)
                # A solo character can recover from a missed ten-second window.
                risen.hp *= .45
                risen.alerted, risen.target_id = survivor.alerted, survivor.target_id
                self._emit_locked(dict(type="status", sourceId=survivor.id, targetId=risen.id,
                                       abilityId="mc_rekindle", status="revived"))
        self._fallen.clear()
        self._revive_at = 0.

    def _lava_spawn_locked(self, parent: Enemy, now: float) -> None:
        # A newly split Spawn cannot split again in the same tick. The cap
        # bounds a prolonged fight even if the group deliberately ignores it.
        if parent.type == SPAWN:
            parent.special_attack_at = now + SPLIT_TIME
            self._upsert_active_effect_locked(parent, parent.id, "mc_split", "buff", SPLIT_TIME, now)
        else:
            parent.special_attack_at = now + 13
        if sum(e.type == SPAWN for e in self.enemies.values()) >= 6:
            return
        x, z = self._reinforcement_position_locked(parent, parent.facing + math.pi / 2)
        spawn = self._spawn_locked(SPAWN, x, z, now)
        spawn.alerted, spawn.target_id = True, parent.target_id
        spawn.special_attack_at = now + SPLIT_TIME
        self._upsert_active_effect_locked(spawn, spawn.id, "mc_split", "buff", SPLIT_TIME, now)
        self._emit_locked(dict(type="status", sourceId=parent.id, targetId=spawn.id,
                               abilityId="mc_split", status="summoned"))

    def _guard_bond_locked(self, guard: Enemy, boss: Enemy | None, now: float) -> None:
        master, key = _BONDS[guard.type]
        linked = boss and boss.type == master and self._distance(guard, boss) <= BOND_RANGE
        buff = next((e for e in guard.active_effects if e["abilityId"] == key), None)
        if linked and not buff:
            self._upsert_active_effect_locked(guard, boss.id, key, "buff", None, now)
            guard.active_effects[-1].update(baseDamage=guard.damage, baseInterval=guard.attack_interval)
            guard.damage *= 1.4
            guard.attack_interval *= .7
        elif not linked and buff:
            guard.damage = buff["baseDamage"]
            guard.attack_interval = buff["baseInterval"]
            guard.active_effects.remove(buff)

    def _burn_mana_locked(self, son: Enemy, now: float) -> None:
        son.special_attack_at = now + 2
        for p in self.players.values():
            if (not self._is_present_locked(p) or p.dead or self._distance(son, p) > 4
                    or self.classes[p.class_id]["resourceType"] != "mana"
                    or self._is_ice_blocked_locked(p, now) or tactics.active(p, "paladin_divine_shield", now)
                    or tactics.active(p, "mc_mana_burn", now)):
                continue
            # Shared lockout across all eight Sons. One swarm cannot drain a
            # solo caster's entire bar in the first pulse.
            p.resource = max(0, p.resource - .08 * p.stats["maxResource"])
            self._upsert_active_effect_locked(p, son.id, "mc_mana_burn", "debuff", 1.8, now)
            self._emit_locked(dict(type="status", abilityId="mc_mana_burn", sourceId=son.id,
                                   targetId=p.id, status="mana_burn", duration=1.8))

    def _tick_guards_locked(self, now: float) -> None:
        if self._revive_at and now >= self._revive_at:
            self._revive_pack_locked(now)
        boss = next((e for e in self.enemies.values() if e.boss), None)
        for guard in list(self.enemies.values()):
            if guard.type in _BONDS:
                self._guard_bond_locked(guard, boss, now)
            if not guard.alerted or now < max(guard.stun_until, guard.special_attack_at):
                continue
            if guard.type in (FIRELORD, SPAWN):
                self._lava_spawn_locked(guard, now)
            elif guard.type == SON:
                self._burn_mana_locked(guard, now)

    def _guard_target_locked(self, enemy: Enemy, target: Enemy | Player, ability_id: str, now: float):
        if ability_id not in ("mc_annihilate", "mc_surge", "mc_dominate_mind"):
            return target
        reach = GUARD_ATTACKS[ability_id]["range"]
        allies = [p for p in self._visible_allies_locked(enemy, now) if self._distance(p, enemy) <= reach]
        if ability_id == "mc_annihilate":
            return random.choice([target, *allies])
        if ability_id == "mc_surge":
            return max([target, *allies], key=lambda p: self._distance(enemy, p))
        return allies[enemy.rotation_index % len(allies)] if allies else target

    @staticmethod
    def _guard_damage_scale(player: Player, effect: dict, now: float) -> float:
        # Modify only incoming hits. A cleanse or expiry takes effect at once
        # without touching permanent armor, resistance or temporary stat buffs.
        if effect["school"] == "fire" and tactics.active(player, "mc_fire_vulnerability", now):
            return 1.5
        if effect["school"] == "physical" and tactics.active(player, "mc_melt_armor", now):
            armor = player.stats.get("armor", 0)
            return (100 + armor) / (100 + .5 * armor)
        return 1

    def _guard_hit_locked(self, player: Player, effect: dict, source: Enemy | None, now: float) -> None:
        key = effect["abilityId"]
        if not source or key not in GUARD_ATTACKS:
            return
        if key == "mc_knockback":
            self._knock_back_locked(player, effect, source)
        elif key == "mc_surge":
            self._knock_back_locked(player, dict(x=effect["fromX"], z=effect["fromZ"]), source)
        elif key in ("mc_fire_vulnerability", "mc_melt_armor"):
            self._upsert_active_effect_locked(player, source.id, key, "debuff", 7, now)
        elif key in _CONTROL:
            self._control_hero_locked(player, source, key, _CONTROL[key], now)
        if key in ("mc_ignite", "mc_lava_blast"):
            player.active_effects[:] = [e for e in player.active_effects if e["abilityId"] != "mc_ignite"]
            self._dot_locked(player, source, "mc_ignite", effect["damage"] * .3, "fire", 1.5, 5, now)
