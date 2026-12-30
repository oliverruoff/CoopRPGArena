"""Hollow Spire. This raid has a separate party, checkpoint, and socket."""
import time

from .raid import RaidExpedition
from .spire_attacks import ATTACKS, pattern
from .spire_data import BLADE, COG, GUARDS, GUARD_ATTACKS, HINTS, LAMP, MOTH, POD, ROOMS, SpireSigils


class SpireGame(RaidExpedition):
    title = "Hollow Spire"
    zone = "spire"
    rooms = ROOMS
    ritual_type = SpireSigils
    guards = GUARDS
    guard_hints = HINTS
    guard_attacks = GUARD_ATTACKS
    boss_attacks = ATTACKS
    attack_pattern = staticmethod(pattern)
    healer = LAMP
    shield_breakers = (LAMP,)
    guarded_bosses = ("spire_oak", "spire_specter", "spire_stag")
    multi_target = ("boss_spire_miasma", "boss_spire_dirge")
    push_attacks = ("boss_spire_rush", "boss_spire_swoop")
    quake_guard = BLADE
    marks = ("boss_spire_curse", "boss_spire_silk")
    ending = "The moon rises. All four wings and the throne are clear."

    def _pack_hint(self):
        pack = self.chamber.packs[self.pack - 1]
        return HINTS[next((unit for unit in (LAMP, POD, BLADE, COG) if unit in pack), pack[0])]

    def _start_enemy_cast_locked(self, enemy, target, ability_id, now):
        if ability_id == "boss_spire_fist":
            target = max([target, *self._visible_allies_locked(enemy, now)], key=lambda p: p.hp)
        super()._start_enemy_cast_locked(enemy, target, ability_id, now)

    def _reinforce_locked(self, boss, now):
        if boss.type == "spire_fist":
            boss.attack_interval *= .65
        adds = {
            "spire_mothqueen": (MOTH, MOTH), "spire_oak": (LAMP, LAMP),
            "spire_knight": (BLADE,), "spire_specter": (LAMP, BLADE),
            "spire_stag": (LAMP, COG),
        }
        for i, unit in enumerate(adds.get(boss.type, ())):
            pos = self._reinforcement_position_locked(boss, boss.facing + (-1 if i else 1) * 1.57)
            guard = self._spawn_locked(unit, *pos, now)
            guard.target_id, guard.alerted = boss.target_id, True
            guard.special_attack_at = now + 1.4 + 3*i
            guard.attack_at = guard.special_attack_at + 3.5

    def _protection_sources(self, boss):
        if boss.phase == 2 and boss.type in self.guarded_bosses:
            return [(e.x, e.z) for e in self.enemies.values() if e.type == LAMP and e.hp > 0]
        return []

    def _kill_enemy_locked(self, enemy_id, killer_id=None):
        enemy = self.enemies.get(enemy_id)
        if enemy and enemy.type == POD and len(self.enemies) > 1:
            self._warn_locked("arena", "spire_decay", [dict(x=enemy.x, z=enemy.z)], enemy.damage, time.monotonic())
        super()._kill_enemy_locked(enemy_id, killer_id)

    def _broadcast_locked(self):
        snapshot = super()._broadcast_locked()
        raid = snapshot["raid"]
        if raid["stage"] == "boss":
            boss = next((e for e in self.enemies.values() if e.boss), None)
            if boss and not boss.casting:
                if raid["links"]:
                    raid["hint"] = "Break the ward! Defeat the Ghostlights to remove 50% damage reduction."
                elif boss.phase == 3:
                    raid["hint"] = "The crown shatters! Dodge the second cut and the eclipse."
                elif boss.phase == 2 and boss.type in self.guarded_bosses:
                    raid["hint"] = "Lanterns extinguished. Focus " + self.chamber.boss_name + "."
        return snapshot
