"""Persistent boss formations. Positions in each group use its hall's axes."""
import math
from collections import Counter
from copy import copy
from dataclasses import dataclass

from .naxx_nav import BOSS_PATHS, HALLS, MESHES


@dataclass
class Formation:
    room: int
    members: tuple
    stations: Counter
    circuit: list

    def position(self, actor):
        x, z = HALLS[self.room]["center"]
        return actor.x+x, actor.z+z

    def patrol(self, dt):
        # The three roaming bosses continue walking on the unloaded floor.
        actor = self.members[0]
        start = self.position(actor)
        target = self.circuit[actor.waypoint]
        if math.dist(start, target) < 1.5:
            actor.waypoint = (actor.waypoint+1) % len(self.circuit)
            return
        mesh = MESHES[int(self.room >= 14)]
        x, z = mesh.toward(start, target)
        actor.facing = math.atan2(x-start[0], z-start[1])
        step = actor.move_speed * dt * .65
        x, z = mesh.clamp((start[0]+math.sin(actor.facing)*step, start[1]+math.cos(actor.facing)*step))
        cx, cz = HALLS[self.room]["center"]
        actor.x, actor.z = x-cx, z-cz


class NaxxPopulation:
    def _create_formation(self, room, now):
        # Isolate the formation builder's combat clocks, terrain and actors.
        # It reuses the encounter's actual scripted opening, including twins,
        # four riders, escorts and the seven alcoves. Never move a player.
        hall = copy(self)
        hall.wave = dict(self.wave, number=room, rank=len(self.cleared)+1)
        hall.mesh = MESHES[int(room >= 14)]
        hall.origin = HALLS[room]["center"]
        hall.enemies, hall.routes = {}, {}
        hall._divided = False
        hall._generate_map_locked()
        boss = hall._build_opening(now)
        self._enemy_seq = hall._enemy_seq
        return Formation(room, tuple(hall.enemies.values()), hall._station_count,
                         BOSS_PATHS.get(int(boss.type[3:]), []))

    def _activate_formation(self, now):
        room = self.wave["number"]
        group = self.residents[room]
        self._reset_encounter()
        self._station_count = group.stations.copy()
        self._siege = 0
        self._evade_at = None
        self.stage, self.pack = "boss", len(self.chamber.packs)
        self.wave.update(boss=True, hint=self.chamber.hint)
        for i, unit in enumerate(group.members):
            # Tune for the party that arrived, preserving IDs, coordinates,
            # facing and patrol progress. Never rescale a fight in progress.
            for field, value in self._enemy_stats_locked(unit.type, i).items():
                setattr(unit, field, value)
            self._scale_raid_enemy(unit)
            self._fit_unit(unit)
            self._tune_boss(unit)
            unit.attack_at = now+1.4
            unit.special_attack_at = now+(1.3+i*1.3 if unit.boss else 2.5)
            self.enemies[unit.id] = unit
        boss = group.members[0]
        if group.circuit:
            self.routes[boss.id] = group.circuit
        self._gated = bool(self._protection_sources(boss))
        return boss

    def _active_room(self):
        return self.wave["number"] if self.stage == "boss" else None

    def _patrol_residents(self, dt):
        for room, group in self.residents.items():
            if group.circuit and room != self._active_room():
                group.patrol(dt)

    def _nearest_formation(self, viewers):
        active = self._active_room()
        best, distance = None, 60.
        for room, group in self.residents.items():
            if room >= 14 or room in self.cleared:
                continue
            # Keep the current room in overlapping sight ranges until the
            # party is clearly closer to a neighbour or its patrol.
            positions = [group.position(unit) for unit in group.members]
            def reachable_distance(player, pos):
                gap = math.dist(player, pos)
                if room != self.wave["number"] and (gap > 30 or self.mesh.blocked(player, pos)):
                    return math.inf
                return gap
            d = min(reachable_distance(p, pos) for p in viewers for pos in positions)
            if room == active:
                d -= 5
            if d < distance:
                best, distance = room, d
        return best

    def _focus_encounter(self, room, now):
        # This is a change of coordinate frame, not a room reset. It must
        # never clear a patrol, refresh a cooldown or cleanse a player.
        old = self.wave["number"]
        if self.stage == "boss":
            for member in self.residents[old].members:
                self.enemies.pop(member.id, None)
                self.routes.pop(member.id, None)
                for player in self.players.values():
                    if player.target_id == member.id:
                        player.target_id = None
        if room != old:
            self._credits[old] = self._rewarded_packs
            self._rewarded_packs = self._credits[room]
            new_origin = HALLS[room]["center"]
            dx, dz = self._local(new_origin)
            self.origin = new_origin
            self.wave.update(number=room, name=self.rooms[room-1].name)
            self._generate_map_locked()
            self._set_exit(room)
            actors = list(self.enemies.values())
            for player in self.players.values():
                actors.append(player)
                actors.extend(player.battle.summons)
                if player.bond.demon:
                    actors.append(player.bond.demon)
            for actor in actors:
                actor.x -= dx
                actor.z -= dz
            for effect in self.ground_effects:
                for key, offset in (("x", dx), ("z", dz), ("fromX", dx), ("fromZ", dz)):
                    if key in effect:
                        effect[key] -= offset
        self._spawn_boss_locked(now)

    def _resident_snapshot(self, snapshot):
        # Compact world markers remain available even while an actor is far
        # outside the camera. Send full models only to nearby explorers.
        players = [self._world(p.x, p.z) for p in self._living() if not p.is_bot]
        markers = {}
        for room, group in self.residents.items():
            if room in self.cleared:
                continue
            active = room == self._active_room()
            leader = self._boss() if active else group.members[0]
            if leader:
                markers[room] = [round(n, 2) for n in group.position(leader)]
            if active or (room >= 14) != (self.wave["number"] >= 14):
                continue
            for actor in group.members:
                pos = group.position(actor)
                if any(math.dist(pos, player) <= 64 for player in players):
                    x, z = self._local(pos)
                    snapshot["enemies"][actor.id] = dict(self._enemy_dict(actor), distant=True,
                                                        position=dict(x=round(x, 2), z=round(z, 2)))
        return markers
