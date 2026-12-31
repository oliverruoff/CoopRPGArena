"""Spatial population for the Core. Compiled coordinates are in world metres."""
import math
import time
from collections import Counter

from .dungeon_nav import Mesh
from .game import load_json
from .molten_guards import COMPANIONS, HOUND, IMP, SON
from .raid_data import CHAMBERS, RAGNAROS

DATA = load_json("molten.json")
FLOORS = DATA["floors"]
MESH = Mesh(FLOORS[0], DATA["nav"][0])
HALLS = {h["room"]: h for h in FLOORS[0]["halls"] if h["room"] > 0}
START = tuple(DATA["start"])
POSTS = DATA["posts"]
STATIONS = {"mc_"+key: points for key, points in DATA["stations"].items()}
CIRCUITS = {"mc_"+str(key): path for key, path in DATA["patrols"]
            if any(r.boss == f"mc_{key}" for r in CHAMBERS)}
PACK = {index: tuple(group) for group in DATA["groups"] for index in group}


def _guard_patrols():
    paths = {int(i): DATA["patrols"][route][1] for i, route in DATA["routes"].items()}

    def sweep(index, waypoint, *points):
        # Leave a circuit at a specific junction and retrace the same path
        # on return. A direct shortcut would cross a lava channel.
        path = paths.get(index, [POSTS[index][1:]])
        split = waypoint + 1
        excursion = [*points, *points[-2::-1]]
        if len(path) > 1:
            excursion.append(path[waypoint])
        paths[index] = path[:split] + excursion + path[split:]

    # Post IDs index the compiled floor population, never bosses or escorts.
    # Lava Surgers cross the imp bridges and check the northern fork.
    sweep(142, 2, (331, -48), (350, -55), (355, -73))
    sweep(143, 2, (351, -73), (376, -76), (391, -83))
    sweep(146, 1, (140, -67), (150, -55), (183, -50), (218, -25))
    # Ancient Core Hounds double back from Garr, Golemagg and Sulfuron.
    sweep(159, 1, (53, -307), (73, -294), (95, -292))
    sweep(163, 4, (537, -187), (579, -214), (593, -238))
    sweep(166, 2, (543, -399), (558, -374), (565, -335))
    # Annihilators cover the formerly unguarded stretches of the caldera
    # ledge, the Executus ramp and the western approach to Geddon's cave.
    sweep(193, 0, (170, -260), (208, -298), (259, -320))
    sweep(188, 0, (631, -372), (646, -362), (658, -334))
    sweep(108, 0, (305, -375), (270, -381), (229, -348))
    # Two linked pairs of giants move on parallel tracks, retaining their
    # respective spacing across the basalt shelf and the first bridgehead.
    for anchor, offsets in ((81, [(27, -18), (42, -18)]),
                            (91, [(-14, 28), (-42, 45), (-57, 33)])):
        for index in PACK[anchor]:
            _, x, z = POSTS[index]
            sweep(index, 0, *((x+dx, z+dz) for dx, dz in offsets))
    return paths


PATROLS = _guard_patrols()


def position(unit):
    return unit.x, unit.z


class CorePopulation:
    def _resident(self, typ, point, now):
        actor = self._spawn_locked(typ, *point, now)
        del self.enemies[actor.id]
        actor.facing = math.atan2(START[0]-actor.x, START[1]-actor.z)
        actor.waypoint = 0
        return actor

    def _formation(self, room, now):
        typ = self.rooms[room-1].boss
        leader = self._resident(typ, HALLS[room]["spawn"], now)
        if typ == RAGNAROS:
            leader.move_speed = 0
            return (leader,)
        counts = Counter()
        group = [leader]
        for kind in COMPANIONS[typ]:
            group.append(self._resident(kind, STATIONS[kind][counts[kind]], now))
            counts[kind] += 1
        return tuple(group)

    def _populate_floor(self, now, retry):
        if not retry:
            self.residents = {room: self._formation(room, now) for room in HALLS if room not in self.cleared}
        else:
            room = self.wave["number"]
            self.residents[room] = self._formation(room, now)
        self.sentries = {i: self._resident(f"mc_{kind}", (x, z), now)
                         for i, (kind, x, z) in enumerate(POSTS) if i not in self.defeated}
        self.posts = {}
        self._scout_at = self._patrol_at = now
        self._scout(now)

    def _refresh_actor(self, unit, slot, now, weight=1.):
        # Scale for current party size and raid progress. The patrol and
        # its client identity survive changes to the area of interest.
        for key, value in self._enemy_stats_locked(unit.type, slot).items():
            setattr(unit, key, value)
        self._scale_raid_enemy(unit)
        self._fit_unit(unit)
        # Thin out very large linked packs without weakening a boss pulled
        # early. Damage already scales with rank in _enemy_stats_locked.
        unit.damage *= weight
        if unit.type == RAGNAROS:
            unit.move_speed = 0
        if unit.boss:
            room, rank = self.wave["number"], self.wave["rank"]
            weight *= (1+.13*(rank-1))/(1+.13*(room-1))
        unit.hp = unit.max_health = round(unit.max_health*weight, 1)
        unit.attack_at = now+1.4
        unit.special_attack_at = now+(1.3 if unit.boss else 2.5)
        self.enemies[unit.id] = unit

    def _encounter_size(self):
        if self._preview:
            return super()._encounter_size()
        return sum(eid not in self.posts for eid in self.enemies)

    def _focus(self, room, now):
        if self.stage == "boss":
            for actor in self.residents[self.wave["number"]]:
                self._unload(actor)
        self._select_room(room)
        self.stage, self.pack = "boss", len(self.chamber.packs)
        self.wave.update(boss=True, hint=self.chamber.hint)
        self._opening_pending = len(self.residents[room]) > 1
        self.bosses[self.chamber.boss]["rotation"] = self.chamber.rotation
        for i, actor in enumerate(self.residents[room]):
            self._refresh_actor(actor, i, now)

    def _unload(self, actor):
        self.enemies.pop(actor.id, None)
        self.posts.pop(actor.id, None)
        self._remove_warnings_locked(actor.id)
        for p in self.players.values():
            if p.target_id == actor.id:
                p.target_id = None

    def _scout(self, now):
        self._scout_at = now + .25
        viewers = [position(p) for p in self._living() if not p.is_bot]
        if not viewers or self.stage not in ("trash", "boss"):
            return
        def distance(unit):
            return min(math.dist(position(unit), p) for p in viewers)
        # Keep whole packs in memory through their resurrection window.
        near = set()
        for i, actor in self.sentries.items():
            if actor.alerted or distance(actor) < (48 if actor.id in self.posts else 38):
                near.update(PACK.get(i, (i,)))
        for eid, index in list(self.posts.items()):
            if index not in near and not self.enemies[eid].alerted:
                self._unload(self.enemies[eid])
        for i in sorted(near):
            unit = self.sentries.get(i)
            if not unit or unit.id in self.posts:
                continue
            weight = min(1., (3/len(PACK.get(i, (i,))))**.68)
            self._refresh_actor(unit, i, now, weight)
            self.posts[unit.id] = i
        # Never change encounters mid-pull, including intermissions in
        # which the boss is absent but his guards are still fighting.
        room = self.wave["number"]
        if self._tank_pull or self._boss_slain or self._submerged or any(
                unit.alerted or unit.hp < unit.max_health
                for eid, unit in self.enemies.items() if eid not in self.posts):
            return
        if self.stage == "boss" and any(u.id not in self.enemies for u in self.residents[room]):
            return
        nearest, limit = None, 42.
        locked = self._locked()
        for number, group in self.residents.items():
            if number in locked:
                continue
            gap = min(map(distance, group))
            if number == room:
                gap -= 4
            if gap < limit and any(not MESH.blocked(v, position(e)) for v in viewers for e in group
                                   if math.dist(v, position(e)) < 46):
                nearest, limit = number, gap
        if nearest and (self.stage != "boss" or room != nearest):
            # Remember the approach, never the boss's feet. A wipe at
            # Ragnaros should not repeat the long return from Executus.
            group = self.residents[nearest]
            approach = min(viewers, key=lambda p: math.dist(p, position(group[0])))
            if min(math.dist(approach, position(e)) for e in group) >= 24:
                self.checkpoint = approach
            self._focus(nearest, now)
        self.wave["aliveEnemies"] = len(self.enemies)

    def _patrol(self, actor, path, now, dt):
        if math.dist(position(actor), path[actor.waypoint]) < 1.4:
            actor.waypoint = (actor.waypoint + 1) % len(path)
        else:
            self._advance_enemy_locked(actor, *path[actor.waypoint], now, dt*.59, patrol=True)

    def _patrol_floor(self, now):
        dt = min(now-self._patrol_at, .35)
        if dt < .2:
            return
        self._patrol_at = now
        for group in self.residents.values():
            boss = group[0]
            if boss.id not in self.enemies and boss.type in CIRCUITS:
                self._patrol(boss, CIRCUITS[boss.type], now, dt)
        for i, path in PATROLS.items():
            unit = self.sentries.get(i)
            if unit and unit.id not in self.enemies:
                self._patrol(unit, path, now, dt)

    def _wander_enemy_locked(self, enemy, now, dt, hazards=()):
        if self._preview:
            return super()._wander_enemy_locked(enemy, now, dt, hazards)
        path = CIRCUITS.get(enemy.type) or PATROLS.get(self.posts.get(enemy.id))
        if path and not enemy.alerted:
            self._patrol(enemy, path, now, dt)

    def _link_pull_locked(self):
        if self._preview:
            return super()._link_pull_locked()
        engaged = [u for u in self.enemies.values() if u.alerted and u.target_id]
        for unit in self.enemies.values():
            if unit.alerted:
                continue
            index = self.posts.get(unit.id)
            for source in engaged:
                other = self.posts.get(source.id)
                linked = index == other or other in PACK.get(index, ())
                if not linked and (self._distance(source, unit) > 5.5 or
                                   MESH.blocked(position(source), position(unit))):
                    continue
                unit.target_id, unit.alerted = source.target_id, True
                unit.special_attack_at = max(unit.special_attack_at, time.monotonic()+1.4)
                break

    def _entourage_locked(self, boss, now):
        if self._preview or boss.type != RAGNAROS:
            return super()._entourage_locked(boss, now)
        for pos in STATIONS[SON]:
            son = self._spawn_locked(SON, *pos, now)
            son.alerted, son.target_id = True, boss.target_id
        self._stagger_guards_locked(now)

    def _guard_death_locked(self, enemy, now):
        if self._preview or enemy.type not in (HOUND, IMP):
            return super()._guard_death_locked(enemy, now)
        # Each linked family owns a separate deadline. The nearby pack
        # across the river must never revive the last hound in this one.
        i = self.posts[enemy.id]
        pack = PACK.get(i, (i,))
        if pack in self._spent_imps:
            return
        survivors = [u for j in pack if (u := self.sentries.get(j)) and j != i and u.type == enemy.type]
        if not survivors:
            self.rekindle.pop(pack, None)
            return
        duration = 10 if enemy.type == HOUND else 7
        if pack not in self.rekindle:
            self.rekindle[pack] = (now+duration, [])
            for unit in survivors:
                self._upsert_active_effect_locked(unit, unit.id, "mc_rekindle", "buff", duration, now)
        self.rekindle[pack][1].append((i, enemy))

    def _revive_families(self, now):
        for pack, (deadline, fallen) in list(self.rekindle.items()):
            if now < deadline:
                continue
            del self.rekindle[pack]
            survivor = next((self.sentries[i] for i in pack if i in self.sentries), None)
            if not survivor:
                continue
            if survivor.type == IMP:
                self._spent_imps.add(pack)
            for i, dead in fallen:
                risen = self._resident(dead.type, position(dead), now)
                self._refresh_actor(risen, i, now)
                risen.hp, risen.max_health, risen.damage = dead.max_health*.45, dead.max_health, dead.damage
                risen.alerted, risen.target_id = survivor.alerted, survivor.target_id
                self.posts[risen.id], self.sentries[i] = i, risen
                self.defeated.discard(i)
                self._emit_locked(dict(type="status", sourceId=survivor.id, targetId=risen.id,
                                       abilityId="mc_rekindle", status="revived"))
