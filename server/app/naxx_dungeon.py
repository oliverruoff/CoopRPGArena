"""Traversal and spatial encounters for the two floors of Naxxramas."""
import math
import time
from collections import Counter

from . import bots
from .naxx_data import GOTHIK, KEL, RIDERS, SPECTRAL, WingSeals, npc, team
from .naxx_nav import BOSS_PATHS, DATA, FLOORS, HALLS, MESHES, NEAR, PATROLS, POISON, POSTS, WEIGHTS, cells
from .naxx_population import NaxxPopulation

WINGS = {1: 3, 4: 6, 7: 9, 10: 13}
# A boss's script, pillars and warning shapes share the hall's local axes.
# Rebase the whole party on crossing, retaining the actual world positions.
HUB = (0., 0.)
STATIONS = {npc(int(unit)): points for unit, points in DATA["stations"].items()}
# The opening soldiers occupy the first two alcoves. Additional attackers
# approach from the five remaining passages while the shield holds.
SIEGE = (team(16427), team(16427, 16428), team(16427), team(16427, 16429), team(16427))


class NaxxDungeon(NaxxPopulation):
    def __init__(self, store=None):
        super().__init__(store)
        self.constants["arenaRadius"] = 1500
        self._reset_floor()

    def _reset_floor(self):
        self.sealed = set()
        self.cleared = set()
        self.residents = {}
        self._credits = Counter()
        self._gate_start = {}
        self.defeated = set()
        self.choosing = False
        self.origin = self.checkpoint = HUB
        self.mesh = MESHES[0]
        self.exit = (0, 22)
        self.posts = {}
        self._field_adds = {}
        self.routes = {}
        self._preview = False
        self._divided = False
        self._scout_at = 0
        self._last_fight = None

    def _restart_to_lobby_locked(self, keep_connected_spectators=True):
        super()._restart_to_lobby_locked(keep_connected_spectators)
        self._reset_floor()

    def _start_wave_locked(self, number):
        self._reset_floor()
        self.choosing = True
        super()._start_wave_locked(number)
        now = time.monotonic()
        self.residents = {room: self._create_formation(room, now) for room in HALLS}

    def _preview_locked(self, number):
        """Set up an isolated pull for debug tools and combat simulations."""
        self._preview = True
        self.residents.clear()
        self.choosing = False
        self.sealed = {n for n in WingSeals.names if n < number}
        self.cleared = set(range(1, number))
        self._travel(number)

    def _world(self, x, z):
        return x+self.origin[0], z+self.origin[1]

    def _local(self, point):
        return point[0]-self.origin[0], point[1]-self.origin[1]

    def _remaining(self, number):
        for first, last in WINGS.items():
            if first <= number <= last:
                return last, [i for i in range(first, last+1) if i not in self.cleared and i != number]
        return None, [15] if number == 14 else []

    def _set_exit(self, number):
        self.exit = (0, 22)
        _, remaining = self._remaining(number)
        if remaining:
            direction = self._local(self.mesh.toward(self.origin, HALLS[remaining[0]]["center"]))
            length = max(1., math.hypot(*direction))
            self.exit = tuple(round(v*min(1., 21/length), 2) for v in direction)

    def _enter_locked(self, number, *, retry=False):
        if self.stage == "gate" and not retry and not self._preview:
            if self.ritual.room in WingSeals.names:
                if not self.ritual.quenched:
                    return
                self.sealed.add(self.ritual.room)
                number = next((i for i in range(1, 14) if i not in self.cleared), 14)
                self.choosing = number < 14
                self.checkpoint = HUB
            else:
                self.checkpoint = self._world(*self.exit)
                _, remaining = self._remaining(self.wave["number"])
                return self._travel(remaining[0], keep_position=True)
        if retry and not self._preview and self.stage == "boss":
            self.residents[number] = self._create_formation(number, time.monotonic())
        self._travel(number, retry=retry)

    def _travel(self, number, *, keep_position=False, retry=False):
        previous = {p.id: (self._world(p.x, p.z), p.input, p.direction, p.facing)
                    for p in self.players.values()} if keep_position else {}
        self.origin = HUB if self.choosing else HALLS[number]["center"]
        self.mesh = MESHES[int(number >= 14)]
        self._divided = False
        self.posts.clear()
        self._field_adds.clear()
        self.routes.clear()
        self._scout_at = 0
        self._last_fight = None
        self._set_exit(number)
        super()._enter_locked(number, retry=retry)
        if self._preview:
            return
        if not retry:
            self._rewarded_packs = self._credits[number]
        if number == 14:
            # The actual corridor to the upper throne is blocked until
            # Sapphiron falls. The crystals use the regular cover renderer.
            for i in range(5):
                x, z = self._local((-134, 21+3.6*i))
                self.map_objects.append(dict(id=f"frost_door_{i}", type="ice", x=x, z=z,
                                             radius=2, variant=i%2, blocksMovement=True, blocksSight=True))
        if self.choosing:
            self.map_objects = [
                dict(id=f"atrium_{i}", type="spire", x=x, z=z, radius=1.65,
                     variant=i, blocksMovement=True, blocksSight=True)
                for i, (x, z) in enumerate(((0, 13), (0, -13), (13, 0), (-13, 0)))
            ]
        for p in self.players.values():
            if not p.was_active or p.spectator:
                continue
            if p.id in previous:
                pos, p.input, p.direction, p.facing = previous[p.id]
                p.x, p.z = self._local(pos)
            else:
                x, z = self._local(self.checkpoint)
                p.x, p.z = x+p.x, z
            self._push_out_of_map_objects_locked(p)
            for pet in p.battle.summons:
                pet.x, pet.z = p.x, p.z
            if p.bond.demon:
                p.bond.demon.x, p.bond.demon.z = p.x, p.z
        self._populate(time.monotonic())

    def _spawn_pack_locked(self, pack, now):
        if self._preview:
            return super()._spawn_pack_locked(pack, now)
        self._reset_encounter()
        self.stage, self.pack, self._tank_pull = "trash", 1, None
        self.wave.update(hint=self.chamber.hint, rank=len(self.cleared)+1)
        if not self.chamber.packs:
            self._spawn_boss_locked(now)

    def _spawn_boss_locked(self, now):
        if not self._preview:
            if boss := self._boss():
                return boss
            return self._activate_formation(now)
        return self._build_opening(now)

    def _build_opening(self, now):
        self._station_count = Counter()
        self._siege = 0
        self._divide_hall(False)
        self._evade_at = None
        boss = super()._spawn_boss_locked(now)
        if not self._preview and boss.type not in RIDERS:
            boss.x, boss.z = self._local(HALLS[self.wave["number"]]["spawn"])
            self._push_out_of_map_objects_locked(boss)
            # Face the entrance used by this group, including in the lair
            # where the approach runs east to west.
            for e in self.enemies.values():
                if self._field_unit(e.id):
                    continue
                x, z = self._world(e.x, e.z)
                e.facing = math.atan2(self.checkpoint[0]-x, self.checkpoint[1]-z)
            if path := BOSS_PATHS.get(int(boss.type[3:])):
                self.routes[boss.id] = path
                boss.waypoint = 0
        return boss

    def _spawn_locked(self, unit, x, z, now):
        enemy = super()._spawn_locked(unit, x, z, now)
        return self._tune_boss(enemy)

    def _tune_boss(self, enemy):
        if enemy.boss and not self._preview:
            room, rank = self.wave["number"], self.wave["rank"]
            if room != rank:
                # The hand-tuned boss stats also grow with the old room
                # order. Preserve the differences between individual bosses.
                factor = (1 + .18*(rank-1)) / (1 + .18*(room-1))
                enemy.hp = enemy.max_health = round(enemy.max_health * factor, 1)
                enemy.damage *= (1 + .085*(rank-1)) / (1 + .085*(room-1))
        return enemy

    def _field_unit(self, eid):
        return eid in self.posts or eid in self._field_adds

    def _summon(self, source, unit, now, angle=math.pi, pos=None):
        if not self._preview and source.boss and unit in STATIONS:
            places = STATIONS[unit]
            i = self._station_count[unit]
            pos = self._local(places[i % len(places)])
            self._station_count[unit] += 1
        guard = super()._summon(source, unit, now, angle, pos)
        if self._field_unit(source.id):
            # Field summons inherit the same pull as their summoner. Being
            # loaded at the same time as a boss does not make them its escort.
            self._field_adds[guard.id] = self._field_adds.get(source.id, source.id)
        return guard

    def _divide_hall(self, closed):
        if self._divided == closed:
            return
        self._divided = closed
        self._map_revision += 1
        if not closed:
            self.map_objects = [o for o in self.map_objects if o["type"] != "soul_gate"]
            return
        self.map_objects.extend(dict(id=f"soul_gate_{z}", type="soul_gate", x=0, z=z, radius=2,
                                     variant=0, blocksMovement=True, blocksSight=True)
                                for z in range(-24, 25, 4))
        for actor in (*self._living(), *self.enemies.values()):
            if abs(actor.x) < 2.6 and abs(actor.z) <= 26:
                actor.x = math.copysign(2.6, actor.x)

    def _tick_defences(self, boss, now):
        if boss.type == GOTHIK:
            self._divide_hall(any(e.type in SPECTRAL for e in self.enemies.values()))
        elif (boss.type == KEL and self._gated and self._siege < len(SIEGE)
              and self._protection_sources(boss) and self._due("siege", now, 6, 6)):
            for kind in SIEGE[self._siege]:
                self._summon(boss, kind, now)
            self._siege += 1

    def _choose_wing(self):
        for p in self._living():
            if p.is_bot or math.hypot(p.x, p.z) < 49:
                continue
            number = (1 if p.z > 0 else 4) if p.x > 0 else (10 if p.z > 0 else 7)
            if WINGS[number] in self.sealed:
                # The sealed doorway leads back to the central portal.
                p.x, p.z = HUB
                continue
            self.choosing = False
            self.checkpoint = HUB
            first = next(i for i in range(number, WINGS[number]+1) if i not in self.cleared)
            self._travel(first, keep_position=True)
            return

    def _populate(self, now):
        if self.choosing or self.stage not in ("trash", "boss") or self._preview or self.wave["number"] >= 14:
            return
        viewers = [self._world(p.x, p.z) for p in self._living() if not p.is_bot]
        if not viewers:
            return
        # The world persists beyond the network's area of interest. Sleeping
        # guards beyond sight are cheap coordinates, never a timed spawn wave.
        near = set()
        for x, z in viewers:
            for cell in cells(x, z, x, z, 38):
                near.update(i for i in NEAR.get(cell, ()) if math.dist((x, z), POSTS[i][1:]) <= 38)
        for eid, index in list(self.posts.items()):
            e = self.enemies.get(eid)
            if not e or (index not in near and not e.alerted and
                         all(math.dist(self._world(e.x, e.z), p) > 48 for p in viewers)):
                self.enemies.pop(eid, None)
                self.routes.pop(eid, None)
                self.posts.pop(eid)
                self._remove_warnings_locked(eid)
                for player in self.players.values():
                    if player.target_id == eid:
                        player.target_id = None
        for index in sorted(near - self.defeated - set(self.posts.values())):
            kind, x, z = POSTS[index]
            e = self._spawn_locked(npc(kind), *self._local((x, z)), now)
            # The catalogue has dense flocks (notably bats and skitterers).
            # An individual in a flock is lighter than a solitary sentry.
            mass = WEIGHTS[index]
            e.hp = e.max_health = round(e.max_health * mass, 1)
            e.damage *= mass
            e.facing = math.atan2(self.checkpoint[0]-x, self.checkpoint[1]-z)
            self.posts[e.id] = index
            if path := PATROLS.get(index):
                self.routes[e.id] = path
                e.waypoint = 0
        for i, path in enumerate(POISON, 1):
            if -i not in self.posts.values() and any(math.dist(v, path[0]) < 36 for v in viewers):
                e = self._spawn_locked(npc(16027), *self._local(path[0]), now)
                self.posts[e.id] = -i
                self.routes[e.id] = path
        if not self.residents:
            return
        room = self._nearest_formation(viewers)
        if room and room != self._active_room():
            if room != self.wave["number"]:
                if self._tank_pull or any(e.alerted for e in self.enemies.values()):
                    return
                if any(p.charge or p.casting for p in self._living()):
                    return
            self._focus_encounter(room, now)

    def _wander_enemy_locked(self, enemy, now, dt, hazards=()):
        path = self.routes.get(enemy.id)
        if not path or enemy.alerted:
            return
        if enemy.type == npc(16027):
            x, z = self._local(path[0])
            tx, tz = self._local(path[-1])
            if self._due(enemy.id, now, .5, 8):
                self._warn_locked(enemy.id, "nx_flood", [dict(fromX=x, fromZ=z, x=tx, z=tz)], 44, now)
            for warning in self.ground_effects:
                if warning.get("sourceId") == enemy.id and warning.get("abilityId") == "nx_flood":
                    t = min(1., max(0., (now-warning["impactAt"])/warning["travel"]))
                    enemy.x, enemy.z = x+(tx-x)*t, z+(tz-z)*t
            return
        tx, tz = self._local(path[enemy.waypoint])
        if math.hypot(tx-enemy.x, tz-enemy.z) < 1.5:
            enemy.waypoint = (enemy.waypoint + 1) % len(path)
        else:
            self._advance_enemy_locked(enemy, tx, tz, now, dt*.65, patrol=True, hazards=hazards)

    def _link_pull_locked(self):
        if self._preview:
            return super()._link_pull_locked()
        engaged = [e for e in self.enemies.values() if e.alerted and e.target_id]
        for e in self.enemies.values():
            if e.alerted or e.type == npc(16027):
                continue
            for source in engaged:
                if self._field_unit(e.id) or self._field_unit(source.id):
                    if (self._distance(e, source) > 6.5 or self._line_of_sight_blocked_locked(
                            e.x, e.z, source.x, source.z)):
                        continue
                e.target_id, e.alerted = source.target_id, True
                e.special_attack_at = max(e.special_attack_at, time.monotonic()+1.4)
                break

    def raid_priority(self, bot, enemy, now):
        if not enemy.alerted and any(e.alerted for e in self.enemies.values()):
            return -200
        if self._divided and enemy.x*bot.x < 0:
            return -100 if not enemy.boss else -150
        if enemy.type in (npc(16573), npc(16698)) and bot.bot_role == "tank":
            # The first tank binds the locust swarm. The second keeps the
            # crypt guards and scarabs off the healers.
            if next((p for p in self._living() if self._frontline(p)), bot) is not bot:
                return 100
        return super().raid_priority(bot, enemy, now)

    def _tick_enemies_locked(self, now, dt):
        if not self._preview:
            self._patrol_residents(dt)
        super()._tick_enemies_locked(now, dt)
        if self._preview or self.choosing:
            return
        boss = self._boss()
        if boss and boss.alerted:
            self._tick_defences(boss, now)
            # A raid can retreat, but cannot kite a platform fight back to
            # the atrium. Patrol bosses may also fight along their circuit.
            path = self.routes.get(boss.id, ())
            radius = max(50, HALLS[self.wave["number"]]["radius"]+12)
            def at_home(actor):
                return math.hypot(actor.x, actor.z) <= radius or any(
                    math.dist(self._world(actor.x, actor.z), pos) <= 28 for pos in path)
            if at_home(boss) and any(at_home(p) for p in self._living()):
                self._evade_at = None
            elif self._evade_at is None:
                self._evade_at = now+5
            elif now >= self._evade_at:
                self._reset_boss_locked(now)
        if any(e.alerted for e in self.enemies.values()):
            self._last_fight = now
        elif self._last_fight is not None and now-self._last_fight > 6 and self._living():
            # Clear corpses between pulls without healing living party members.
            self._last_fight = None
            for p in self.players.values():
                if self._is_present_locked(p) and p.dead:
                    self._restore_locked(p, now, refill=False)

    def _reset_boss_locked(self, now):
        self._divide_hall(False)
        for eid in list(self.enemies):
            if not self._field_unit(eid):
                self._remove_warnings_locked(eid)
                self.routes.pop(eid, None)
                del self.enemies[eid]
        self._thaw_ice()
        self._phase = 1
        for p in self.players.values():
            if p.target_id not in self.enemies:
                p.target_id = None
        self.residents[self.wave["number"]] = self._create_formation(self.wave["number"], now)
        self._spawn_boss_locked(now)

    def _pull_target_locked(self, player):
        order = super()._pull_target_locked(player)
        if self._preview or not order or self._tank_pull:
            return order
        # Do not send tanks across a room full of guards just because a boss
        # appeared behind them. Prefer a nearby, visible pull from this hall.
        eligible = (e for e in self.enemies.values() if e.type not in self.passive_guards and
                    not self._line_of_sight_blocked_locked(player.x, player.z, e.x, e.z))
        return min(eligible, key=lambda e: (e.id != player.target_id, self._target_distance(player, e)),
                   default=None)

    def _kill_enemy_locked(self, enemy_id, killer_id=None):
        index = self.posts.get(enemy_id)
        self.routes.pop(enemy_id, None)
        if index is not None and index >= 0:
            self.defeated.add(index)
            # Credit for exploring is capped per approach and persists on a wipe.
            if self._rewarded_packs < len(self.chamber.packs):
                self._rewarded_packs += 1
                self._award_exploration()
        super()._kill_enemy_locked(enemy_id, killer_id)
        self.posts.pop(enemy_id, None)
        self._field_adds.pop(enemy_id, None)

    def _award_exploration(self):
        for player in self.players.values():
            if self._is_present_locked(player):
                self._give_xp_locked(player, self._level_xp(player.level) - player.xp)

    def _clear_wave_locked(self, now):
        if not self._preview:
            if self.stage == "trash":
                self._tank_pull = None
                return
            if self.stage == "boss":
                while self._rewarded_packs < len(self.chamber.packs):
                    self._rewarded_packs += 1
                    self._award_exploration()
                number = self.wave["number"]
                self.cleared.add(number)
                self.residents.pop(number, None)
                last, remaining = self._remaining(number)
                self.ritual = self.ritual_type(last if last and not remaining else 0)
                self._set_exit(number)
                self._gate_start = {p.id: (p.x, p.z) for p in self._living()}
                if number == 14:
                    self.map_objects = [o for o in self.map_objects if not o["id"].startswith("frost_door_")]
                    self._map_revision += 1
                self.posts.clear()
                self._field_adds.clear()
                self.routes.clear()
        super()._clear_wave_locked(now)
        if self._preview and self.stage == "gate" and self.ritual.locked:
            for player in self._living():
                player.x, player.z = 0, 14

    def _gate_heroes_locked(self):
        x, z = self.exit
        # A regular exit is a suggested direction. Leaving the room by
        # another route is equally valid. Portals still need their ritual.
        walk = not self._preview and self.ritual.room == 0
        return {p.id for p in self._living() if not p.is_bot and (
            math.hypot(p.x-x, p.z-z) <= 3.2 or
            (walk and p.id in self._gate_start and math.dist((p.x, p.z), self._gate_start[p.id]) >= 8))}

    def _tick_players_locked(self, now, dt):
        super()._tick_players_locked(now, dt)
        if self._preview:
            return
        if self.choosing:
            self._choose_wing()
        if now >= self._scout_at:
            self._scout_at = now+.25
            self._populate(now)

    def _regroup_locked(self, leaders, now, pull=None):
        if self.enemies and self.stage != "gate":
            return super()._regroup_locked(leaders, now, pull)
        for bot in self._living():
            if not bot.is_bot or bot.casting or bot.charge:
                continue
            bots.upgrade(self, bot)
            bot.think_at = now+.1
            leader = min(leaders, key=lambda p: self._distance(p, bot))
            bot.target_id = None
            if self._distance(bot, leader) > (2 if bot.bot_role == "tank" else 4):
                bots.steer(bot, *self._approach_direction(bot, leader.x, leader.z))
            else:
                bots.steer(bot, 0, 0)

    def _approach_direction(self, actor, x, z):
        if self._divided and actor.x*x < 0 and not (min(abs(actor.z), abs(z)) >= 27 and actor.z*z > 0):
            # A party starting on just one side can still take the outer
            # aisle. Cross beyond the last bar before turning back inwards.
            side = math.copysign(1, actor.z + z)
            if abs(actor.z) > 24:
                side = math.copysign(1, actor.z)
            x = math.copysign(4, actor.x if abs(actor.z) < 27 else x)
            z = side*29
        goal = self.mesh.toward(self._world(actor.x, actor.z), self._world(x, z))
        return super()._approach_direction(actor, *self._local(goal))

    def _push_out_of_map_objects_locked(self, entity, *, jumping=False):
        super()._push_out_of_map_objects_locked(entity, jumping=jumping)
        self._clamp_actor_to_arena_locked(entity)

    def _clamp_actor_to_arena_locked(self, actor):
        actor.x, actor.z = self._local(self.mesh.clamp(self._world(actor.x, actor.z)))

    def _line_of_sight_blocked_locked(self, x1, z1, x2, z2):
        return (super()._line_of_sight_blocked_locked(x1, z1, x2, z2) or
                self.mesh.blocked(self._world(x1, z1), self._world(x2, z2)))

    def _broadcast_locked(self):
        snapshot = super()._broadcast_locked()
        if not self.wave["number"]:
            return snapshot
        raid = snapshot["raid"]
        seals = self.sealed | ({self.ritual.room} if self.ritual.quenched else set())
        raid["seals"]["count"] = len(seals)
        raid["cleared"] = len(self.cleared)
        if self.choosing:
            raid.update(roomName="The Necropolis", objective="Choose your wing",
                        hint="Follow an unsealed passage out of the central atrium.")
        elif self.stage == "trash":
            raid.update(objective=f"Reach {self.chamber.boss_name}",
                        hint="Scout the patrols. Pull one group at a time and keep your healer in sight.")
            if unit := next((e for e in self.enemies.values() if e.alerted), None):
                raid.update(objective=unit.name, hint=self.guard_hints[unit.type])
        elif self._divided:
            raid.update(objective="Living in the west · Spirits in the east")
        elif self.stage == "boss" and self.chamber.boss == KEL and self._gated and not self._preview:
            raid.update(objective=f"Defend the centre · {len(raid['links'])} attackers")
        elif self.stage == "gate" and self.ritual.quenched:
            raid.update(objective="Enter the Frostwyrm Lair" if len(seals) == 4 else "Return to the atrium",
                        hint="Step into the portal to take the party with you.")
        elif self.stage == "gate" and not self.ritual.locked and not self._preview:
            _, remaining = self._remaining(self.wave["number"])
            raid.update(objective=f"Explore toward {self.rooms[remaining[0]-1].name}",
                        hint="Keep walking or take another passage.")
        raid["dungeon"] = dict(origin=self.origin, exit=self.exit, goal=self.exit,
                               defeated=sorted(self.cleared), bosses=self._resident_snapshot(snapshot),
                               choosing=self.choosing, seals=sorted(seals))
        return snapshot

    def _personalize_locked(self, snapshot, player_id, include_static):
        snapshot = super()._personalize_locked(snapshot, player_id, include_static)
        if include_static:
            snapshot["naxxFloors"] = FLOORS
        raid = snapshot["raid"]
        if "dungeon" not in raid:
            return snapshot
        hero = self.players.get(player_id)
        pos = self._world(hero.x, hero.z) if hero and not hero.spectator else self.origin
        if self.stage == "gate":
            end = self._world(0, 17) if self.ritual.locked else self._world(*self.exit)
        elif boss := self._boss():
            end = self._world(boss.x, boss.z)
        elif group := self.residents.get(self.wave["number"]):
            end = group.position(group.members[0])
        else:
            end = HALLS[self.wave["number"]]["spawn"]
        goal = self._local(self.mesh.toward(pos, end))
        snapshot["raid"] = dict(raid, dungeon=dict(raid["dungeon"], goal=[round(v, 2) for v in goal]))
        return snapshot

    def _gate_action_locked(self, player, msg):
        if msg["type"] == "raid_advance" and self.ritual.room not in WingSeals.names:
            return
        if msg["type"] == "raid_quench" and math.hypot(player.x, player.z-17) > 5:
            return
        super()._gate_action_locked(player, msg)
