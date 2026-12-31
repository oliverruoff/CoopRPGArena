"""A continuous Molten Core instance with a single world coordinate frame."""
import math
import time

from . import bots, tactics
from .encounters import danger_clearance
from .molten_guards import DESTROYER, GIANT, RAGER
from .molten_population import CorePopulation, FLOORS, HALLS, MESH, START, position
from .raid import RaidGame
from .raid_data import GOLEMAGG
from .raid_seals import SEALS


class MoltenCore(CorePopulation, RaidGame):
    boss_auto_multiplier = 3.0
    multi_target = (*RaidGame.multi_target, "boss_doom")

    def __init__(self, store=None):
        self._preview = False
        super().__init__(store)
        self.constants["arenaRadius"] = 1200
        self._reset_floor()

    def _reset_floor(self):
        self._preview = False
        self.sealed, self.cleared, self.defeated = set(), set(), set()
        self.residents, self.sentries, self.posts = {}, {}, {}
        self.rekindle = {}
        self._spent_imps = set()
        self._last_fight = None
        self.checkpoint = START
        self.fire_pit = HALLS[9]["center"]
        self.ragnaros_site = HALLS[10]["spawn"]

    def _restart_to_lobby_locked(self, keep_connected_spectators=True):
        super()._restart_to_lobby_locked(keep_connected_spectators)
        self._reset_floor()

    def _start_wave_locked(self, number):
        self._reset_floor()
        super()._start_wave_locked(number)

    def _preview_locked(self, number):
        # The isolated combat laboratory stays available for mechanic tests.
        self._preview = True
        self.fire_pit, self.ragnaros_site = (0., 0.), (0., 5.)
        super()._preview_locked(number)

    async def debug_action(self, action, payload):
        if action != "raid_survey":
            return await super().debug_action(action, payload)
        # Test-mode camera tour. Use the real mesh, guards and resident
        # patrols, with a fresh checkpoint just outside the requested fight.
        async with self._lock:
            number = payload.get("room")
            if self.match_state == "lobby" or type(number) is not int or number not in HALLS:
                return {"ok": False}
            self._reset_floor()
            self.cleared = set(range(1, number))
            self.sealed = set(SEALS).intersection(self.cleared)
            x, z = HALLS[number]["spawn"]
            self.checkpoint = MESH.clamp((x, z-18))
            self._enter_locked(number)
            return {"ok": True}

    def _generate_map_locked(self):
        if self._preview:
            return super()._generate_map_locked()
        self.map_objects = []
        self._map_revision += 1

    def _living(self):
        return [p for p in self.players.values() if not p.dead and self._is_present_locked(p)]

    def _locked(self):
        if len(self.sealed) < len(SEALS) or 1 not in self.cleared:
            return [9, 10]
        return [10] if 9 not in self.cleared else []

    def _select_room(self, room):
        self.wave.update(number=room, name=self.rooms[room-1].name, rank=len(self.cleared)+1,
                         boss=False, hint=self.rooms[room-1].hint)
        self.ritual = self.ritual_type(room)
        self._phase = 1
        self._engaged_at = self._heat_at = None

    def _enter_locked(self, number, *, retry=False):
        if self._preview:
            return super()._enter_locked(number, retry=retry)
        # Only the initial deployment and an explicit retry move the party.
        # All other transitions leave health, movement and cooldowns alone.
        super()._enter_locked(number, retry=retry)
        self.rekindle.clear()
        self._last_fight = None
        for p in self.players.values():
            if not p.was_active or p.spectator:
                continue
            p.x, p.z = MESH.clamp((self.checkpoint[0]+p.x, self.checkpoint[1]))
            for pet in p.battle.summons:
                pet.x, pet.z = p.x, p.z
            if p.bond.demon:
                p.bond.demon.x, p.bond.demon.z = p.x, p.z
        self._populate_floor(time.monotonic(), retry)

    def _spawn_pack_locked(self, pack, now):
        if self._preview:
            return super()._spawn_pack_locked(pack, now)
        self._submerged = self._tank_pull = None
        self._opening_pending = self._boss_slain = False
        self.stage, self.pack = "trash", 1
        self._select_room(self.wave["number"])

    def attack_pattern(self, key, boss, mark, allies, cover):
        if key == "boss_teleport":
            return [dict(x=self.fire_pit[0], z=self.fire_pit[1])]
        if key == "boss_doom":
            # Everyone gets an escape route. Overlapping circles still apply
            # a single debuff and there is a second chance to dispel it.
            return [mark, *(dict(x=p.x, z=p.z) for p in allies if self._distance(boss, p) <= 42)]
        return super().attack_pattern(key, boss, mark, allies, cover)

    def _warn_locked(self, source_id, ability_id, shapes, damage, now):
        source = self.enemies.get(source_id)
        if (not self._preview and source and (source.boss or source.type in (GIANT, DESTROYER)) and source.casting
                and ability_id in ("enemy_swing", "enemy_bolt")):
            shapes = [dict(shape, _strike=source.casting["targetId"], _targetOnly=True) for shape in shapes]
        super()._warn_locked(source_id, ability_id, shapes, damage, now)

    def _resolve_warnings_locked(self, now):
        # Boss and giant strikes follow the tank. Only the marked hero can
        # take this hit. Special attacks still use their own dodge shapes.
        for warning in self.ground_effects:
            if target := warning.get("_strike"):
                victim = self.players.get(target)
                warning["_hit"].update(pid for pid in self.players if pid != target)
                if victim:
                    warning.update(x=victim.x, z=victim.z)
        super()._resolve_warnings_locked(now)

    def _warning_damage_locked(self, player, effect, source, scale, now):
        key = effect["abilityId"]
        if effect.get("_strike") or (not self._preview and source and source.boss and key == "auto_attack"):
            if not source or self.enemies.get(source.id) is not source:
                return 0
            if MESH.blocked(position(source), position(player)):
                return 0
            if effect.get("_strike") and source.boss:
                scale *= 1.8
        return super()._warning_damage_locked(player, effect, source, scale, now)

    def _dodge_boss_locked(self, bot, now):
        if bot.dead or bot.charge or now < bot.think_at:
            return
        # A melee companion needs nearly two seconds to escape an explosion
        # from the centre. Retreat beyond every imminent pulse, but exclude
        # raid-wide curses, which are handled by the normal dispel action.
        zones = [e for e in self.ground_effects if e.get("telegraph") and e["abilityId"] in self.boss_attacks
                 and bot.id not in e["_hit"] and e["impactAt"] - now < 2.2
                 and (e["radius"] <= 10 or "cone" in e)]
        if self._preview or not zones:
            return super()._dodge_boss_locked(bot, now)
        clearance = min(danger_clearance(e, bot.x, bot.z) for e in zones)
        if clearance > 1.1:
            return super()._dodge_boss_locked(bot, now)
        probe = max(.7, 1.3 - clearance)

        def score(direction):
            x, z = bot.x + direction[0]*probe, bot.z + direction[1]*probe
            if MESH.blocked(position(bot), (x, z)):
                return -math.inf
            return min(danger_clearance(e, x, z) for e in zones)

        self._interrupt_movement_locked(bot)
        bots.steer(bot, *max(bots.DIRECTIONS, key=score))
        bot.think_at = now + .1

    def _tick_heat(self, boss, now):
        if self._engaged_at is None:
            self._engaged_at, self._heat_at = now, now+6
        if now < self._heat_at:
            return
        # The chamber heats up during a pull. Healing and mitigation work
        # regardless of class or assigned role. Leaving its radius is safe.
        self._heat_at = now+6.25
        intensity = 20 + min(25, max(0, now-self._engaged_at-90)*.375)
        party = self._living()
        target = next((hero for hero in party if hero.id == boss.target_id), None)
        for hero in party:
            if self._distance(hero, boss) <= 42 and not tactics.protected(hero, now):
                # The threat holder can move the hot spot away from allies.
                # Each tick uses the normal armor and shield rules.
                close = target and hero is not target and self._distance(hero, target) < 8
                self._dot_locked(hero, boss, "mc_heat", intensity + (8 if close else 0), "fire", 3, 6.1, now)

    def _surface_locked(self, now):
        super()._surface_locked(now)
        # Defeating the last Son releases mana once. The drain still hurts
        # during the intermission, but casters can sustain the final phase.
        if not self._preview:
            for hero in self._living():
                if self.classes[hero.class_id]["resourceType"] == "mana":
                    maximum = hero.stats["maxResource"]
                    hero.resource = min(maximum, hero.resource + .75 * maximum)
            # Give tanks time to reclaim Ragnaros after the threat reset.
            self._engaged_at, self._heat_at = now, now+10

    def _clamp_actor_to_arena_locked(self, actor):
        if self._preview or not self.wave["number"]:
            return super()._clamp_actor_to_arena_locked(actor)
        actor.x, actor.z = MESH.clamp(position(actor))

    def _push_out_of_map_objects_locked(self, entity, *, jumping=False):
        super()._push_out_of_map_objects_locked(entity, jumping=jumping)
        if not self._preview and self.wave["number"]:
            self._clamp_actor_to_arena_locked(entity)

    def _line_of_sight_blocked_locked(self, x, z, tx, tz):
        if self._preview:
            return super()._line_of_sight_blocked_locked(x, z, tx, tz)
        return MESH.blocked((x, z), (tx, tz))

    def _approach_direction(self, actor, x, z):
        if not self._preview:
            x, z = MESH.toward(position(actor), (x, z))
        return super()._approach_direction(actor, x, z)

    def _pull_target_locked(self, player):
        order = super()._pull_target_locked(player)
        if self._preview or not order or self._tank_pull:
            return order
        eligible = (e for e in self.enemies.values() if self._target_distance(player, e) <= 32
                    and not MESH.blocked(position(player), position(e)))
        return min(eligible, key=lambda e: (e.id != player.target_id, self._target_distance(player, e)),
                   default=None)

    def _enemy_can_see_locked(self, enemy, player, now=None):
        if (not self._preview and not player.is_bot and self._target_distance(player, enemy) < 1.5
                and not self._is_stealthed_locked(player, now if now is not None else time.monotonic())):
            return not MESH.blocked(position(enemy), position(player))
        return super()._enemy_can_see_locked(enemy, player, now)

    def raid_priority(self, bot, enemy, now):
        if not self._preview and not enemy.alerted and any(e.alerted for e in self.enemies.values()):
            return -200
        return super().raid_priority(bot, enemy, now)

    def _regroup_locked(self, leaders, now, pull=None):
        if self._preview or self.enemies:
            return super()._regroup_locked(leaders, now, pull)
        for bot in self._living():
            if bot.is_bot and not bot.casting and not bot.charge:
                bots.upgrade(self, bot)
                bot.think_at = now+.1
                leader = min(leaders, key=lambda p: self._distance(p, bot))
                direction = self._approach_direction(bot, leader.x, leader.z)
                bots.steer(bot, *(direction if self._distance(bot, leader) > 3 else (0, 0)))

    def _dismiss_guards(self, boss):
        if self._preview:
            return super()._dismiss_guards(boss)
        if boss.type == GOLEMAGG:
            for unit in list(self.enemies.values()):
                if unit.type == RAGER:
                    self._unload(unit)
        return False

    def _kill_enemy_locked(self, enemy_id, killer_id=None):
        if self._preview or enemy_id not in self.enemies:
            return super()._kill_enemy_locked(enemy_id, killer_id)
        index = self.posts.get(enemy_id)
        super()._kill_enemy_locked(enemy_id, killer_id)
        if index is not None:
            self.sentries.pop(index, None)
            self.posts.pop(enemy_id, None)
            self.defeated.add(index)
        # Idle sentries in the neighbouring tunnel must not hold the boss
        # reward hostage. Finish any additional packs actually pulled.
        if self.stage == "boss" and self._boss_slain and not self._encounter_size() and not any(
                unit.alerted for unit in self.enemies.values()):
            self._clear_wave_locked(time.monotonic())

    def _clear_wave_locked(self, now):
        if self._preview:
            return super()._clear_wave_locked(now)
        if self.stage != "boss" or not self._boss_slain:
            return
        room = self.wave["number"]
        for unit in list(self.enemies.values()):
            self._unload(unit)
        self.cleared.add(room)
        self.residents.pop(room)
        self._tank_pull = None
        self.ritual.site = tuple(HALLS[room]["center"])
        self._finished_at = now
        super()._clear_wave_locked(now)

    def _gate_heroes_locked(self):
        return super()._gate_heroes_locked() if self._preview else set()

    def _gate_action_locked(self, player, msg):
        if self._preview:
            return super()._gate_action_locked(player, msg)
        if msg["type"] == "raid_quench" and math.dist(position(player), self.ritual.site) <= 5:
            super()._gate_action_locked(player, msg)

    def _tick_players_locked(self, now, dt):
        super()._tick_players_locked(now, dt)
        if self._preview:
            return
        if self.stage == "gate" and not self.ritual.locked and now-self._finished_at >= 2.:
            if self.ritual.quenched:
                self.sealed.add(self.ritual.room)
            self.checkpoint = self.ritual.site
            self.wave["number"] = next(i for i in range(1, 11) if i not in self.cleared)
            self._spawn_pack_locked(1, now)
            self._scout_at = now
        if now >= self._scout_at:
            self._scout(now)

    def _tick_enemies_locked(self, now, dt):
        if self._preview:
            return super()._tick_enemies_locked(now, dt)
        self._patrol_floor(now)
        self._revive_families(now)
        super()._tick_enemies_locked(now, dt)
        if (boss := self._boss()) and boss.alerted:
            self._tick_heat(boss, now)
        if any(e.alerted for e in self.enemies.values()):
            self._last_fight = now
        elif self._last_fight and now-self._last_fight > 6 and self._living():
            self._last_fight = None
            for p in self.players.values():
                if p.dead and self._is_present_locked(p):
                    self._restore_locked(p, now, refill=False)

    def _resume_party_locked(self, pause):
        super()._resume_party_locked(pause)
        if not self._preview and self._engaged_at is not None:
            self._engaged_at += pause
            self._heat_at += pause
        self.rekindle = {pack: (end+pause, fallen) for pack, (end, fallen) in self.rekindle.items()}

    def _destination(self):
        if self.stage in ("gate", "victory"):
            return self.ritual.site
        if self.stage == "boss":
            target = self._boss() or next((e for eid, e in self.enemies.items() if eid not in self.posts), None)
            if target:
                return position(target)
        return position(self.residents[self.wave["number"]][0])

    def _broadcast_locked(self):
        snapshot = super()._broadcast_locked()
        if self._preview or not self.wave["number"]:
            return snapshot
        raid = snapshot["raid"]
        markers = {}
        viewers = [position(p) for p in self._living() if not p.is_bot]
        for room, group in self.residents.items():
            active = self.stage == "boss" and room == self.wave["number"]
            if not active or self._boss():
                markers[room] = [round(v, 2) for v in position(group[0])]
            if not active:
                for unit in group:
                    if any(math.dist(position(unit), p) < 52 for p in viewers):
                        snapshot["enemies"][unit.id] = dict(self._enemy_dict(unit), distant=True)
        raid["cleared"] = len(self.cleared)
        raid["seals"]["count"] = len(self.sealed)
        goal = self._destination()
        raid["dungeon"] = dict(origin=[0, 0], exit=goal, goal=goal, choosing=False, bosses=markers,
                               defeated=sorted(self.cleared), seals=sorted(self.sealed), locked=self._locked())
        if self.rekindle:
            seconds = min(end for end, _ in self.rekindle.values()) - time.monotonic()
            raid.update(objective=f"Rekindle in {max(1, math.ceil(seconds))}s · Finish the pack")
        elif self.stage == "trash":
            raid.update(objective=f"Reach {self.chamber.boss_name}",
                        hint="Follow the route or explore another branch. Pull one patrol at a time.")
            if any(math.dist(v, HALLS[room]["center"]) < 42 for room in self._locked() for v in viewers):
                if len(self.sealed) < len(SEALS):
                    raid.update(objective=f"Locked · {len(self.sealed)} of 7 runes doused")
                elif 1 not in self.cleared:
                    raid.update(objective="Locked · Defeat Lucifron")
                else:
                    raid.update(objective="Locked · Defeat Executus")
        elif self.stage == "gate" and not self.ritual.locked:
            raid.update(objective="Continue through the Core", hint="Follow the green route to the next encounter.")
        elif self.stage == "boss" and self._engaged_at is not None:
            raid["hint"] += " · Core Heat burns within 42 m. Stay 8 m from the boss's target."
        return snapshot

    def _personalize_locked(self, snapshot, player_id, include_static):
        snapshot = super()._personalize_locked(snapshot, player_id, include_static)
        if include_static:
            snapshot["moltenFloors"] = FLOORS
        raid = snapshot["raid"]
        hero = self.players.get(player_id)
        if hero and "dungeon" in raid:
            dungeon = raid["dungeon"]
            goal = MESH.toward(position(hero), dungeon["goal"])
            snapshot["raid"] = dict(raid, dungeon=dict(dungeon, goal=goal))
        return snapshot
