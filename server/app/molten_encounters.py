"""Boss entourage, phase transitions and encounter objectives in Molten Core."""
from __future__ import annotations

import math
import time
from collections import Counter

from . import tactics
from .game import Enemy, Player
from .legacy import ProfileStore
from .molten_effects import MoltenEffects
from .molten_guards import (
    ANCIENT, BOND_RANGE, COMPANIONS, DESTROYER, ELITE, FIRELORD, FIRESWORN, FLAMEWAKER, GIANT, HEALER, PRIEST,
    HOUND, IMP, PROTECTOR, RAGER, SON, SPAWN, WALKER,
)
from .raid_data import EXECUTUS, GARR, GEDDON, GOLEMAGG, MAGMADAR, RAGNAROS, SULFURON


# World scale of the combat models. The guide's turntable frames each model
# independently. A hound's footprint is longer than a Flamewaker's coiled tail.
MODEL_SIZES = {
    MAGMADAR: 4.5, GARR: 4.1, GEDDON: 4.15, GOLEMAGG: 4.65, RAGNAROS: 5.7,
    GIANT: 1.85, DESTROYER: 2.05, IMP: .86, RAGER: 1.55, ANCIENT: 1.8,
    FIRELORD: 1.65, SPAWN: .82, FIRESWORN: .98, SON: 1.04,
}


class MoltenEncounters(MoltenEffects):
    _submerged: Enemy | None = None
    _opening_pending = False
    fire_pit = (0., 0.)
    ragnaros_site = (0., 5.)

    def _encounter_size(self):
        return len(self.enemies)

    def __init__(self, store: ProfileStore | None = None):
        super().__init__(store)
        self.constants["pveHealthPerAlly"]["regular"] = .60
        self._reset_guards_locked()
        for room, row in zip(self.rooms, self._guide):
            units = COMPANIONS[room.boss]
            row["packs"] = [dict(Counter(pack)) for pack in room.packs]
            row["companions"] = dict(Counter(units))
            if any(FIRELORD in pack for pack in room.packs):
                units += (SPAWN,)
            row["guards"].extend(dict(id=u, name=self.guards[u]["name"], hint=self.guard_hints[u])
                                 for u in dict.fromkeys(units))
            if room.boss == GOLEMAGG:
                quake = self.boss_attacks["boss_earthquake"]
                row["attacks"].append(dict(id="boss_earthquake", name=quake["name"], hint=quake["hint"],
                                           windup=quake["windup"], lethal=False))

    def _spawn_pack_locked(self, pack, now):
        self._submerged = None
        self._opening_pending = False
        self._reset_guards_locked()
        super()._spawn_pack_locked(pack, now)

    def spawn_enemy_locked(self, typ, position=None, *, slot=None):
        enemy = super().spawn_enemy_locked(typ, position, slot=slot)
        return self._fit_unit(enemy)

    def _fit_unit(self, enemy):
        size = MODEL_SIZES.get(enemy.type, 3.8 if enemy.boss else 1.15)
        enemy.model_size = round(size * (1.16 if enemy.elite else 1), 3)
        footprint = 1.02 if enemy.type in (MAGMADAR, HOUND, RAGER, ANCIENT) else .86
        enemy.hit_radius = round(enemy.model_size * footprint, 3)
        # Stop just outside the ring when pursuing a tank. Spell telegraphs
        # retain their own radii, including the safe gap after Magma Blast.
        enemy.attack_range = max(enemy.attack_range, enemy.hit_radius + 1.15)
        # Keep the catalog name even when the shared PvE scaler empowers a guard.
        if enemy.elite:
            enemy.name = self.guards[enemy.type]["name"]
        return enemy

    @property
    def boss_z(self):
        return 5 if self.chamber.boss == RAGNAROS else super().boss_z

    def _spawn_boss_locked(self, now):
        self._reset_guards_locked()
        boss = super()._spawn_boss_locked(now)
        self.bosses[boss.type]["rotation"] = self.chamber.rotation
        self._opening_pending = bool(COMPANIONS[boss.type]) and boss.type != RAGNAROS
        if boss.type == RAGNAROS:
            boss.move_speed = 0
        else:
            self._entourage_locked(boss, now)
        return boss

    def _enemy_target_locked(self, enemy, now):
        target = super()._enemy_target_locked(enemy, now)
        # Waiting to read the guide must not synchronize the healers' first casts.
        if target and self._opening_pending:
            self._opening_pending = False
            self._stagger_guards_locked(now)
        return target

    def _stagger_guards_locked(self, now):
        for i, guard in enumerate(e for e in self.enemies.values() if not e.boss):
            guard.attack_at = now + 1.4 + i * .38
            guard.special_attack_at = now + 2.4 + i * 1.45

    def _entourage_locked(self, boss, now):
        units = COMPANIONS[boss.type]
        for i, unit in enumerate(units):
            angle = boss.facing + math.pi / 2 + i * math.tau / len(units)
            x, z = self._reinforcement_position_locked(boss, angle)
            guard = self._spawn_locked(unit, x, z, now)
            if boss.alerted:
                guard.alerted, guard.target_id = True, boss.target_id
        if boss.alerted:
            self._stagger_guards_locked(now)

    def _protection_sources(self, boss):
        guard = {GOLEMAGG: RAGER, SULFURON: PRIEST}.get(boss.type)
        return [(e.x, e.z) for e in self.enemies.values()
                if e.type == guard and self._distance(boss, e) <= BOND_RANGE]

    def _boss(self):
        return next((e for e in self.enemies.values() if e.boss), None)

    def _reinforce_locked(self, boss, now):
        """One transition at half health. Golemagg's final enrage is separate."""
        if boss.type == MAGMADAR:
            boss.attack_interval *= .58
            boss.move_speed *= 1.35
            self._upsert_active_effect_locked(boss, boss.id, "mc_frenzy", "buff", None, now)
        elif boss.type == RAGNAROS:
            self._interrupt_enemy_locked(boss, "submerged")
            self._submerged = self.enemies.pop(boss.id)
            boss.dots.clear()
            for player in self.players.values():
                if player.target_id == boss.id:
                    player.target_id = None
            self._entourage_locked(boss, now)
            self.wave["aliveEnemies"] = len(self.enemies)

    def _surface_locked(self, now):
        boss = self._submerged
        self._submerged = None
        self._phase = boss.phase = 3
        self.enemies[boss.id] = boss
        boss.threat.clear()
        boss.last_special = None
        boss.attack_at, boss.special_attack_at = now + 3, now + 1.5
        self.wave["hint"] = "Ragnaros returns! Stand between 4.5 and 8 m from Magma Blast to evade both hits."

    def _dismiss_guards(self, boss):
        # The Firesworn and Flamewakers must be finished even after their master falls.
        return boss.type == GOLEMAGG

    def _kill_enemy_locked(self, enemy_id, killer_id=None):
        enemy = self.enemies.get(enemy_id)
        now = time.monotonic()
        if enemy and enemy.hp <= 0:
            # Even a lethal critical strike must respect the encounter's health gate.
            if enemy.type == RAGNAROS and enemy.phase == 1:
                enemy.hp = .5 * enemy.max_health
                return
            if enemy.type == RAGER and self._boss():
                return
        if enemy and not enemy.boss:
            self._guard_death_locked(enemy, now)
            if enemy.type == SON and self._submerged and self._encounter_size() == 1:
                # Restore him before removing the last Son so there is no empty
                # tick that could trigger victory or grant another pack reward.
                self._surface_locked(now)
            elif enemy.type == FIRESWORN and (boss := self._boss()):
                boss.attack_interval *= .92
            elif enemy.type in (ELITE, HEALER) and self._encounter_size() == 2:
                boss = self._boss()
                if boss and boss.type == EXECUTUS:
                    self._emit_locked(dict(type="status", sourceId=boss.id, targetId=boss.id,
                                           abilityId="mc_surrender", status="surrendered"))
                    self._remove_warnings_locked(boss.id)
                    del self.enemies[boss.id]
                    self._boss_slain = True
                    for p in self.players.values():
                        if p.target_id == boss.id:
                            p.target_id = None
        super()._kill_enemy_locked(enemy_id, killer_id)

    def _damage_enemy_locked(self, player, enemy, raw, school, threat_multiplier, ability_id=None):
        if enemy.id not in self.enemies:
            return
        now = time.monotonic()
        if tactics.active(enemy, "mc_banish", now):
            return
        if enemy.type == EXECUTUS:
            # Executus surrenders at full health. Hitting him can still start the pull.
            raw = 0
        if school != "physical":
            if tactics.active(enemy, "mc_reflection", now):
                self._reflect_locked(player, enemy, raw, now)
                return
            if tactics.active(enemy, "mc_dampen", now):
                raw *= .5
        elif tactics.active(player, "boss_demoralizing_shout", now):
            raw *= .75
        previous = enemy.threat.get(player.id, 0)
        super()._damage_enemy_locked(player, enemy, raw, school, threat_multiplier, ability_id)
        # Executus is immune until his retinue falls. Let attacks against
        # those guards earn threat on him too, otherwise only healing does.
        if enemy.type in (ELITE, HEALER) and (boss := self._boss()) and boss.type == EXECUTUS:
            gained = enemy.threat.get(player.id, 0) - previous
            if gained > 0:
                boss.threat[player.id] = boss.threat.get(player.id, 0) + gained
        if enemy.type == RAGNAROS and enemy.phase == 1:
            enemy.hp = max(enemy.hp, enemy.max_health * .5)
        if enemy.type == RAGER and enemy.hp < enemy.max_health * .5 and self._boss():
            restored = enemy.max_health - enemy.hp
            enemy.hp = enemy.max_health
            self._emit_locked(dict(type="heal", sourceId=enemy.id, targetId=enemy.id,
                                   abilityId="mc_magma_bond", amount=round(restored, 1), school="fire"))

    def _tick_enemies_locked(self, now, dt):
        if self.stage not in ("trash", "boss"):
            return
        self._tick_guards_locked(now)
        boss = self._boss()
        if boss and boss.type == RAGNAROS:
            boss.x, boss.z = self.ragnaros_site
        if boss and boss.type == GOLEMAGG and boss.hp <= .1 * boss.max_health and boss.phase != 3:
            boss.phase = 3
            boss.attack_interval *= .55
            boss.special_attack_at = now
            boss.last_special = None
            self.bosses[GOLEMAGG]["rotation"] = ("boss_earthquake", "boss_pyroblast")
        super()._tick_enemies_locked(now, dt)
        self._space_guards_locked(now, dt)

    def _space_guards_locked(self, now, dt):
        """Keep pursuing guards from disappearing into Garr or another guard."""
        if dt <= 0 or len(self.enemies) < 2:
            return
        actors = list(self.enemies.values())
        for i, guard in enumerate(actors):
            # Never slide a boss, a controlled mob, or a caster out of its warning.
            if (guard.boss or not guard.alerted or guard.casting or now < guard.stun_until
                    or tactics.frozen(guard, now) or tactics.protected(guard, now)):
                continue
            dx = dz = 0.
            for j, other in enumerate(actors):
                if guard is other:
                    continue
                # The ring includes projecting weapons. Leave some room for
                # those to cross while keeping the bodies visually distinct.
                clearance = .79 * (guard.hit_radius + other.hit_radius)
                distance = self._distance(guard, other)
                if distance >= clearance:
                    continue
                if distance < .001:
                    dx += clearance if i > j else -clearance
                else:
                    weight = (clearance - distance) / distance
                    dx += (guard.x - other.x) * weight
                    dz += (guard.z - other.z) * weight
            length = math.hypot(dx, dz)
            if length > .001:
                step = min(guard.move_speed * dt / length, .65)
                guard.x += dx * step
                guard.z += dz * step
                self._push_out_of_map_objects_locked(guard)
                self._clamp_actor_to_arena_locked(guard)

    def _resume_party_locked(self, pause):
        super()._resume_party_locked(pause)
        self._resume_guards_locked(pause)
        for player in self.players.values():
            if "mc_counter" in player.cooldowns:
                player.cooldowns["mc_counter"] += pause
        for actor in (*self.players.values(), *self.enemies.values()):
            for effect in actor.active_effects:
                key = effect["abilityId"]
                if key.startswith(("mc_", "boss_")) and key not in ("mc_rekindle", "mc_split") and effect.get("endAt"):
                    effect["startedAt"] += pause
                    effect["endAt"] += pause
                    if effect.get("stun"):
                        actor.stun_until = max(actor.stun_until, effect["endAt"])
            for dot in actor.dots:
                if dot["abilityId"].startswith(("mc_", "boss_")):
                    dot["endAt"] += pause
                    dot["nextTick"] += pause

    def _clear_wave_locked(self, now):
        for player in self.players.values():
            player.active_effects[:] = [e for e in player.active_effects
                                        if not e["abilityId"].startswith(("mc_", "boss_"))]
        super()._clear_wave_locked(now)

    def raid_priority(self, bot: Player, enemy: Enemy, now: float) -> int:
        """Companions leave controlled guards alone and follow the encounter objectives."""
        if tactics.active(enemy, "mc_banish", now) or tactics.active(enemy, tactics.SHEEP, now):
            return -120
        if enemy.type in (EXECUTUS, RAGER):
            return -100
        if enemy.type == GARR or enemy.type == SPAWN:
            return 35
        if bot.bot_role != "tank" and enemy.type in (PRIEST, HEALER, PROTECTOR, FLAMEWAKER, WALKER):
            return 18
        return 0

    def _broadcast_locked(self):
        snapshot = super()._broadcast_locked()
        raid = snapshot["raid"]
        if raid["stage"] == "trash" and self._revive_at:
            seconds = max(1, math.ceil(self._revive_at - time.monotonic()))
            survivors = sum(e.type in (HOUND, IMP) for e in self.enemies.values())
            raid["objective"] = f"Rekindle in {seconds}s · {survivors} left"
        if raid["stage"] == "gate" and self.ritual.locked:
            raid.update(objective=f"Douse the {raid['seals']['name']} rune",
                        hint="Use Douse or stand in the glowing pool. Hold still for 2 seconds.")
        if raid["stage"] == "boss":
            boss = self._boss()
            if self._submerged:
                raid.update(objective=f"Sons of Flame · {self._encounter_size()} left", phase=2)
            elif not boss:
                raid.update(objective=f"Finish the guards · {self._encounter_size()} left",
                            hint="Defeat the remaining guards to open the gate.")
            elif boss.type == EXECUTUS:
                raid["objective"] = f"Guards defeated · {9 - self._encounter_size()} / 8"
        return snapshot
