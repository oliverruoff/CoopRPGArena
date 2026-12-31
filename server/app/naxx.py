"""Naxxramas. Cooperative, fifteen-room expedition with four wing seals."""
import math
import time
from collections import Counter

from . import tactics
from .legacy import ProfileStore
from .naxx_attacks import ATTACKS, pattern
from .naxx_data import (
    ANUB, FAERLINA, GOTHIK, GLUTH, GROBBULUS, HEIGAN, KEL, LOATHEB, MAEXXNA,
    MOGRAINE, NOTH, OPENING, PACK_SUMMONS, PATCHWERK, RIDERS, RIDER_ATTACK,
    RIDER_NAMES, ROOMS, SAPPHIRON, SIZES, SPECTRAL, SPIRITS, SUMMONS, THADDIUS,
    TWINS, WingSeals, npc, team,
)
from .naxx_effects import NaxxEffects
from .naxx_dungeon import NaxxDungeon
from .naxx_guards import GUARDS, GUARD_ATTACKS, HINTS
from .raid import RaidExpedition

CORNERS = ((-12, -12), (12, 12), (12, -12), (-12, 12))
PASSIVE = {*SPIRITS.values(), *team(16486, 16286, 16420, 16027, 16360)}
SHIELDS = {
    GOTHIK: (*SPECTRAL, *SUMMONS[GOTHIK]),
    THADDIUS: TWINS,
    KEL: OPENING[KEL],
    NOTH: SUMMONS[NOTH],
}


class NaxxEncounters(NaxxEffects, RaidExpedition):
    title = "Naxxramas"
    zone = "naxx"
    rooms = ROOMS
    ritual_type = WingSeals
    heal_between_rooms = False
    extra_guards = False
    linked_pull = True
    passive_guards = PASSIVE
    # These can return indefinitely. Leave time to damage the boss between
    # swarms, broods, web wraps, warriors, spores, slimes and zombie waves.
    recurring_adds = team(16573, 16698, 17055, 16486, 16984, 16286, 16290, 16360)
    guards = GUARDS
    guard_hints = HINTS
    guard_attacks = GUARD_ATTACKS
    healer = npc(16020)
    boss_attacks = ATTACKS
    attack_pattern = staticmethod(pattern)
    multi_target = ("boss_nx_rain", "boss_nx_venom", "boss_nx_lightning", "boss_nx_plague")
    marks = ("boss_nx_wrap", "boss_nx_blink", "boss_nx_injection", "boss_nx_blast",
             "boss_nx_chains", "boss_nx_icebolt", "boss_nx_fissure", "boss_nx_blizzard")
    push_attacks = ("boss_nx_impale", "nx_bash", "nx_knock")
    ending = "The four wings are sealed. Kel'Thuzad has fallen."

    def __init__(self, store: ProfileStore | None = None):
        super().__init__(store)
        self.constants["pveHealthPerAlly"]["regular"] = .6
        for unit, name in RIDER_NAMES.items():
            self.bosses[unit] = dict(self.bosses[MOGRAINE], id=unit, name=name,
                                     rotation=("boss_nx_" + RIDER_ATTACK[unit],))
        for room, row in zip(self.rooms, self._guide):
            units = OPENING.get(room.boss, ()) + SUMMONS.get(room.boss, ())
            row["companions"] = dict(Counter(units))
            row["packs"] = [dict(Counter(pack + (team(16027) if room.boss == GROBBULUS else ())))
                            for pack in room.packs]
            if room.boss == MOGRAINE:
                row["boss"] = "The Four Horsemen"
            for pack in room.packs:
                for unit in pack:
                    units += PACK_SUMMONS.get(unit, ())
            if room.boss == GROBBULUS:
                units += team(16027)
            for unit in dict.fromkeys(units):
                if unit in RIDERS:
                    hint = ATTACKS["boss_nx_" + RIDER_ATTACK[unit]]["hint"]
                    row["guards"].append(dict(id=unit, name=RIDER_NAMES[unit], hint=hint))
                else:
                    row["guards"].append(dict(id=unit, name=GUARDS[unit]["name"], hint=HINTS[unit]))
        self._reset_encounter()

    def _reset_encounter(self):
        self._timers = {}
        self._revive = None
        self._brood = 0
        self._guardians = 0
        self._charge_round = 0
        self._opened = False
        self._gated = False

    def _due(self, key, now, first, period=math.inf):
        """Start clocks on engagement, never while a party reads the guide."""
        if now < self._timers.setdefault(key, now + first):
            return False
        self._timers[key] = now + period
        return True

    def _resume_party_locked(self, pause):
        super()._resume_party_locked(pause)
        for key in self._timers:
            self._timers[key] += pause
        for actor in (*self.players.values(), *self.enemies.values()):
            for effect in (*actor.active_effects, *actor.dots):
                if effect["abilityId"].startswith(("nx_", "boss_nx_")):
                    for field in ("startedAt", "endAt", "nextTick"):
                        if effect.get(field) is not None:
                            effect[field] += pause

    def _clear_wave_locked(self, now):
        if self.stage == "boss" and self.chamber.boss == SAPPHIRON:
            self._thaw_ice()
        for player in self.players.values():
            player.active_effects[:] = [e for e in player.active_effects
                                        if not e["abilityId"].startswith(("nx_", "boss_nx_"))]
        super()._clear_wave_locked(now)

    def spawn_enemy_locked(self, typ, position=None, *, slot=None):
        enemy = super().spawn_enemy_locked(typ, position, slot=slot)
        return self._fit_unit(enemy)

    def _fit_unit(self, enemy):
        typ = enemy.type
        size = SIZES.get(typ, 3.8 if enemy.boss else 1.15)
        enemy.model_size = round(size * (1.16 if enemy.elite else 1), 3)
        enemy.hit_radius = round(enemy.model_size * .86, 3)
        enemy.attack_range = max(enemy.attack_range, enemy.hit_radius + 1.15)
        if enemy.elite:
            enemy.name = self.guards[typ]["name"]
        if typ in RIDERS or typ in team(16236, 16385):
            enemy.move_speed = 0
        elif typ == npc(16360):
            enemy.move_speed = 1.9
        elif typ == npc(16243):
            self._status(enemy, enemy, "nx_ward", 300, time.monotonic(), buff=True)
        return enemy

    def _spawn_pack_locked(self, pack, now):
        self._reset_encounter()
        if not self.chamber.packs:
            self._spawn_boss_locked(now)
            return
        super()._spawn_pack_locked(pack, now)
        if self.chamber.boss == GROBBULUS:
            self._spawn_locked(npc(16027), -21, 0, now)

    def _spawn_boss_locked(self, now):
        self._reset_encounter()
        boss = super()._spawn_boss_locked(now)
        kind = boss.type
        if kind == MOGRAINE:
            boss.x, boss.z = CORNERS[0]
            for i, unit in enumerate(RIDERS[1:], 1):
                rider = self._spawn_locked(unit, *CORNERS[i], now)
                rider.special_attack_at += 1.3 * i
        elif kind == GOTHIK:
            for i, unit in enumerate(OPENING[kind]):
                self._spawn_locked(unit, -12, -6 + 6 * i, now)
        elif kind == THADDIUS:
            for unit, x in zip(TWINS, (-10, 10)):
                self._spawn_locked(unit, x, 0, now)
        elif kind == KEL:
            for unit, pos in zip(OPENING[kind], ((-20, -8), (20, -8), (0, 23), (20, 7))):
                self._summon(boss, unit, now, pos=pos)
        else:
            for i, unit in enumerate(OPENING.get(kind, ())):
                angle = math.pi + (i - (len(OPENING[kind]) - 1) / 2) * .78
                self._summon(boss, unit, now, angle)
        self._gated = bool(self._protection_sources(boss))
        return boss

    def _summon(self, source, unit, now, angle=math.pi, pos=None):
        x, z = pos or self._reinforcement_position_locked(source, angle)
        guard = self._spawn_locked(unit, x, z, now)
        guard.alerted, guard.target_id = source.alerted, source.target_id
        return guard

    def _boss(self):
        return next((e for e in self.enemies.values() if e.boss), None)

    def _protection_sources(self, boss):
        units = SHIELDS.get(boss.type)
        return [(e.x, e.z) for e in self.enemies.values() if e.type in units] if units else []

    def _enemy_target_locked(self, enemy, now):
        if enemy.type in PASSIVE:
            return None
        target = super()._enemy_target_locked(enemy, now)
        if enemy.boss and self._protection_sources(enemy):
            if target:
                for ally in self.enemies.values():
                    if not ally.alerted and not self._field_unit(ally.id):
                        ally.target_id, ally.alerted = target.id, True
            return None
        return target

    def _damage_enemy_locked(self, player, enemy, raw, school, threat_multiplier, ability_id=None):
        if enemy.id not in self.enemies or enemy.type == npc(16027):
            return
        now = time.monotonic()
        if (enemy.boss and self._protection_sources(enemy)) or enemy.type in SPIRITS.values():
            raw = 0
        if enemy.type == npc(16243) and school == "nature" and tactics.active(enemy, "nx_ward", now):
            raw *= .15
        # Defensive builds trade damage for reliable threat. Warriors, bears
        # and Frost Presence already get the base game's x2 threat bonus.
        if self._frontline(player):
            threat_multiplier *= 4 if player.class_id == "paladin" else 2
            if (enemy.type == GLUTH and (wound := tactics.active(player, "boss_nx_wound", now))
                    and wound["stacks"] >= 2):
                threat_multiplier *= .25
        if tactics.active(player, "nx_bloom", now):
            raw *= 1.6
            threat_multiplier = 0
        if tactics.active(player, "boss_nx_harvest", now):
            raw *= .68
        if enemy.type == THADDIUS and (sign := self._sign(player, now)):
            same = sum(1 for ally in self._living() if ally != player and
                       self._sign(ally, now) == sign and self._distance(player, ally) < 7)
            raw *= 1 + .25 * min(same, 4)
        super()._damage_enemy_locked(player, enemy, raw, school, threat_multiplier, ability_id)

    def _dismiss_guards(self, boss):
        return boss.type not in RIDERS or sum(e.boss for e in self.enemies.values()) == 1

    def _kill_enemy_locked(self, enemy_id, killer_id=None):
        enemy = self.enemies.get(enemy_id)
        if not enemy:
            return
        now = time.monotonic()
        # Death triggers run before removing the last body of a wave. Direct
        # server room skips despawn live actors and must not create successors.
        if enemy.hp <= 0:
            self._on_death(enemy, now)
        if enemy.type == npc(16486):
            for player in self.players.values():
                player.active_effects[:] = [e for e in player.active_effects if e["sourceId"] != enemy_id]
        if self._preview and self.stage == "trash" and enemy.type != npc(16027):
            others = [e for e in self.enemies.values() if e != enemy]
            if others and all(e.type == npc(16027) for e in others):
                for poison in others:
                    super()._kill_enemy_locked(poison.id)
        super()._kill_enemy_locked(enemy_id, killer_id)

    def _on_death(self, enemy, now):
        kind = enemy.type
        if kind == npc(16573):
            for angle in (-1, 1):
                self._summon(enemy, npc(16698), now, angle)
        elif kind == npc(16286):
            for player in self._living():
                if self._distance(enemy, player) <= 8:
                    self._status(player, enemy, "nx_bloom", 15, now, buff=True)
        elif kind in SPECTRAL:
            for i, unit in enumerate(SPECTRAL[kind]):
                self._summon(enemy, unit, now, pos=(12 + i * 4, (list(SPECTRAL).index(kind) - 1) * 6))
        elif kind in RIDERS and not self._dismiss_guards(enemy):
            self._summon(enemy, SPIRITS[kind], now, pos=CORNERS[RIDERS.index(kind)])
        elif kind in TWINS:
            if any(e.type in TWINS and e.id != enemy.id for e in self.enemies.values()):
                self._timers["revive"] = now + 5
                self._revive = kind
            else:
                self._revive = None
        elif kind == npc(16164):
            for add in list(self.enemies.values()):
                if add.type in PACK_SUMMONS[kind] and (self._preview or self._field_adds.get(add.id) == enemy.id):
                    super()._kill_enemy_locked(add.id)
                    self._field_adds.pop(add.id, None)
        elif kind in team(16034, 16297):
            key = "nx_explode" if kind == npc(16034) else "nx_grub"
            self._warn_locked("arena", key, [dict(x=enemy.x, z=enemy.z)], enemy.damage * 2, now)
            self.ground_effects[-1]["_hit"].update(self.enemies)

    def _reinforce_locked(self, boss, now):
        if boss.type == NOTH:
            self._interrupt_enemy_locked(boss)
            boss.x, boss.z = 0, 22
            for i, unit in enumerate(SUMMONS[NOTH]):
                self._summon(boss, unit, now, pos=((i-1)*5, 6))
            self._gated = True
        elif boss.type == HEIGAN:
            boss.x, boss.z = 0, 20
            boss.move_speed = 0
        elif boss.type == GLUTH:
            self._pulse(boss, "nx_decimate", now)
            self._timers["decimate"] = now + 35

    def _pulse(self, enemy, key, now, power=1):
        if key == "nx_decimate":
            # The pulse leaves everyone at 5% HP. Hold Gluth's other attacks
            # through the telegraph and two healing casts after the impact.
            recovery = now + self.enemy_attacks[key]["windup"] + 4
            enemy.attack_at = max(enemy.attack_at, recovery)
            enemy.auto_attack_at = max(enemy.auto_attack_at or 0, recovery)
            enemy.special_attack_at = max(enemy.special_attack_at, recovery)
        self._warn_locked(enemy.id, key, [dict(x=enemy.x, z=enemy.z)], enemy.damage * power, now)

    def _tick_enemies_locked(self, now, dt):
        super()._tick_enemies_locked(now, dt)
        if self.stage not in ("boss", "trash") or not any(e.alerted for e in self.enemies.values()):
            return
        boss = self._boss()
        if not self._opened and (not boss or boss.alerted):
            self._opened = True
            engaged = (e for e in self.enemies.values() if e.alerted and (not boss or not self._field_unit(e.id)))
            for i, enemy in enumerate(engaged):
                enemy.special_attack_at = max(enemy.special_attack_at, now + i * .65)
        for enemy in list(self.enemies.values()):
            if enemy.id in self.enemies and not enemy.boss and now >= enemy.stun_until and enemy.alerted:
                self._tick_guard(enemy, boss, now, dt)
        if not boss or boss.id not in self.enemies or not boss.alerted:
            return
        if self._revive and now >= self._timers["revive"]:
            self._summon(boss, self._revive, now, pos=(-10 if self._revive == TWINS[0] else 10, 0))
            self._revive = None
        if self._gated:
            if self._protection_sources(boss):
                return
            self._gated = False
            boss.special_attack_at = now + 1
            if boss.type == NOTH:
                boss.x, boss.z = 0, 3
                self._push_out_of_map_objects_locked(boss)
                boss.threat.clear()
                boss.target_id = None
        self._tick_encounter(boss, now)

    def _tick_guard(self, unit, boss, now, dt):
        kind = unit.type
        if kind == npc(16486):
            if not any(tactics.active(p, "nx_wrap", now, unit.id) for p in self._living()):
                self._kill_enemy_locked(unit.id)
        elif kind in PACK_SUMMONS and self._due(unit.id, now, 2):
            for i, add in enumerate(PACK_SUMMONS[kind]):
                self._summon(unit, add, now, i * math.pi)
        elif kind == npc(16420) and self._due(unit.id, now, 7, 8) and self._count(16419) < 8:
            self._summon(unit, npc(16419), now)
        elif kind == npc(16142) and self._due(unit.id, now, 2.5):
            if self._brood < 3:
                self._brood += 1
                self._summon(unit, kind, now)
        elif kind == npc(16027) and self._due(unit.id, now, .5, 8):
            end = 22 if unit.x < 0 else -22
            self._warn_locked(unit.id, "nx_flood", [dict(fromX=unit.x, fromZ=0, x=end, z=0)], 44, now)
        elif kind == npc(16027):
            for warning in self.ground_effects:
                if warning.get("sourceId") == unit.id and warning.get("abilityId") == "nx_flood":
                    progress = min(1., max(0., (now - warning["impactAt"]) / warning["travel"]))
                    unit.x = warning["fromX"] + progress * (warning["x"] - warning["fromX"])
        elif kind == npc(16168) and unit.hp <= .3 * unit.max_health and not unit.casting:
            if self._due(unit.id, now, 0):
                self._start_enemy_cast_locked(unit, unit, "nx_stone", now)
        elif kind in team(15978, 16244, 16447) and unit.hp <= .3 * unit.max_health:
            if self._due(unit.id, now, 0):
                self._status(unit, unit, "nx_frenzy", 15, now, buff=True)
        elif kind == npc(16360) and boss:
            if self._distance(unit, boss) <= boss.hit_radius + 1:
                boss.hp = min(boss.max_health, boss.hp + .05 * boss.max_health)
                self._kill_enemy_locked(unit.id)
            else:
                self._advance_enemy_locked(unit, boss.x, boss.z, now, dt)
        elif kind == npc(16427) and any(self._distance(p, unit) < 4 for p in self._living()):
            if self._due(unit.id, now, 0):
                self._pulse(unit, "nx_blast", now, 2.2)
                self._timers["blast" + unit.id] = now + 1.5
        if kind == npc(16427) and now >= self._timers.get("blast" + unit.id, math.inf):
            self._kill_enemy_locked(unit.id)

    def _count(self, number):
        # Sleeping patrols share the same world as the encounter. Count
        # only the actual summoned type when limiting reinforcements.
        kind = npc(number)
        return sum(e.type == kind for e in self.enemies.values())

    def _tick_encounter(self, boss, now):
        kind = boss.type
        # A defended group still needs enough damage. The encounter clock
        # starts after the opening shield, and pauses with the party.
        if self._due("berserk", now, 95 if kind == PATCHWERK else 180):
            for foe in self.enemies.values():
                if foe.boss:
                    self._status(foe, foe, "nx_berserk", 600, now, buff=True)
                    foe.attack_interval *= .5
                    foe.move_speed *= 1.8
        if tactics.active(boss, "nx_berserk", now) and self._due("berserk_hits", now, 1, 3):
            self._pulse(boss, "nx_doom", now, 2)
        if kind in (FAERLINA, GLUTH) and self._due("frenzy", now, 9, 21):
            self._status(boss, boss, "nx_frenzy", 16, now, buff=True)
        if kind == MAEXXNA:
            if self._due("brood", now, 4, 17) and self._count(17055) < 8:
                for i in range(3):
                    self._summon(boss, npc(17055), now, i * math.tau / 3)
        if (kind == MAEXXNA and boss.hp <= .3 * boss.max_health or
                kind == PATCHWERK and boss.hp <= .05 * boss.max_health):
            if self._due("frenzy", now, 0):
                self._status(boss, boss, "nx_frenzy", 60, now, buff=True)
        if kind == NOTH and self._due("warriors", now, 16, 20) and self._count(16984) < 5:
            self._summon(boss, npc(16984), now)
        elif kind == HEIGAN and self._due("burn", now, 4, 8):
            self._pulse(boss, "nx_mana_burn", now, .24)
        elif kind == LOATHEB:
            if self._due("spore", now, 3, 14) and self._count(16286) < 4:
                self._summon(boss, npc(16286), now)
            if self._due("doom", now, 120, 10):
                self._pulse(boss, "nx_doom", now, 3)
        elif kind in RIDERS and self._due("marks", now, 6, 9):
            for rider in self.enemies.values():
                if rider.type in RIDERS or rider.type in SPIRITS.values():
                    self._pulse(rider, "nx_mark_rider", now)
        elif kind == GROBBULUS and self._due("poison_trail", now, 6, 12):
            self._cloud(boss, boss.x, boss.z, now)
        elif kind == GLUTH:
            if self._due("zombies", now, 5, 14) and self._count(16360) < 9:
                for x in (-7, 7):
                    self._summon(boss, npc(16360), now, pos=(x, -19 if boss.z > 0 else 19))
            if boss.phase == 2 and self._due("decimate", now, 35, 35):
                self._pulse(boss, "nx_decimate", now)
        elif kind == THADDIUS and self._due("charges", now, 4, 4):
            living = self._living()
            signs = {self._sign(player, now) for player in living}
            if {-1, 1}.issubset(signs):
                for player in living:
                    if not self._sign(player, now):
                        continue
                    self._warn_locked(boss.id, "nx_charge_arc",
                                      [dict(x=player.x, z=player.z, _carrier=player.id)], boss.damage * .6, now)
        elif kind == SAPPHIRON and self._due("aura", now, 4, 6):
            self._pulse(boss, "nx_pulse", now, .13)
        elif kind == KEL and boss.hp <= boss.max_health * .4 and self._guardians < 5:
            if self._due("guardians", now, 0, 4):
                angle = self._guardians * math.tau / 5
                self._summon(boss, npc(16441), now, pos=(22 * math.sin(angle), 22 * math.cos(angle)))
                self._guardians += 1

    def raid_priority(self, bot, enemy, now):
        if enemy.type in SPIRITS.values() or enemy.type in team(16506, 16803, 16027):
            return -120
        if enemy.boss and self._protection_sources(enemy):
            return -110
        if enemy.type == npc(16441):
            # Finish Kel'Thuzad while a second tank picks up nearby Guardians.
            # Don't chase fresh spawns to the rim or abandon the main tank.
            if bot.bot_role != "tank":
                return -55
            boss = self._boss()
            main = self.players.get(boss.target_id) if boss else None
            if (main and main is not bot and self._frontline(main) and not main.dead
                    and self._target_distance(bot, enemy) < 5 and enemy.target_id != bot.id):
                return 105
        if enemy.type in RIDERS:
            mark = tactics.active(bot, "nx_mark_" + enemy.type, now)
            if mark and mark["stacks"] >= 2:
                return -65
        if bot.bot_role == "tank" and enemy.boss:
            # Keep control while the rest of the party breaks cocoons and
            # kills the adds. An ensnared tank still has to get free.
            if not tactics.active(bot, "nx_wrap", now):
                return 70
        if enemy.type in TWINS:
            return 50 * enemy.hp / enemy.max_health
        if enemy.type in team(16486, 16360, 16126, 16981, 16505, 16573, 16164, 16286):
            return 55
        return 0

    def _broadcast_locked(self):
        snapshot = super()._broadcast_locked()
        raid, boss = snapshot["raid"], self._boss()
        if raid["stage"] == "boss" and boss:
            now = time.monotonic()
            raid["phase"] = self._phase
            if self._revive:
                seconds = max(0, math.ceil(self._timers["revive"] - now))
                raid["objective"] = f"Finish the other twin · {seconds}s"
            elif raid["links"]:
                raid["objective"] = f"Break the shield · {len(raid['links'])} guards"
            elif boss.type in RIDERS:
                raid.update(bossName="The Four Horsemen",
                            objective=f"Horsemen · {sum(e.boss for e in self.enemies.values())} remaining")
            elif tactics.active(boss, "nx_frenzy", now):
                raid["objective"] = f"{boss.name} · Frenzy!"
            elif boss.type == KEL and self._guardians:
                raid["objective"] = f"Defeat Kel'Thuzad · Guardians {self._guardians}/5"
        if raid["stage"] == "gate" and self.ritual.locked:
            raid.update(objective=f"Seal the {raid['seals']['name']} wing",
                        hint="Use the seal or stand inside the circle. Hold still for two seconds.")
        return snapshot


class NaxxGame(NaxxDungeon, NaxxEncounters):
    """Run the encounter scripts inside the shared, persistent necropolis."""
