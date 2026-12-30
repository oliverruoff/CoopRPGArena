from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any


@dataclass(slots=True)
class Charge:
    target_id: str
    amount: float
    remaining: float

    def advance(self, actor: Any, target: Any, effect: dict, dt: float) -> None:
        # Follow a moving target, but never chase farther than the spell's range.
        dx, dz = target.x - actor.x, target.z - actor.z
        distance = math.hypot(dx, dz)
        if distance == 0:
            return
        actor.facing = math.atan2(dx, dz)
        stop = effect["stopDistance"] + getattr(target, "hit_radius", 0)
        step = min(effect["speed"] * dt, self.remaining, max(0, distance - stop))
        actor.x += dx * step / distance
        actor.z += dz * step / distance
        self.remaining -= step


@dataclass(slots=True)
class HeroicLeap:
    start_x: float
    start_z: float
    x: float
    z: float
    amount: float
    elapsed: float = 0

    duration = .72

    def advance(self, actor: Any, dt: float) -> bool:
        self.elapsed = min(self.duration, self.elapsed + dt)
        t = max(0, (self.elapsed - .09) / (self.duration - .09))
        actor.facing = math.atan2(self.x-self.start_x, self.z-self.start_z)
        actor.x = self.start_x + t * (self.x-self.start_x)
        actor.z = self.start_z + t * (self.z-self.start_z)
        return self.elapsed >= self.duration

    def land(self, game, actor, pvp):
        actor.charge = None
        if pvp:
            game._resolve_arena_position_locked(actor, 1)
        else:
            game._clamp_actor_to_arena_locked(actor)
            game._push_out_of_map_objects_locked(actor, jumping=True)
        skill = game.abilities["warrior_heroic_leap"]
        effect = skill["effects"][0]
        radius = effect["radius"]
        game._emit_locked(dict(type="ground_impact", sourceId=actor.id, abilityId=skill["id"],
                               x=actor.x, y=getattr(actor, "y", 0), z=actor.z, radius=radius))
        target_distance = game._distance if pvp else game._target_distance
        for victim in list((game.players if pvp else game.enemies).values()):
            if victim.hp <= 0 or target_distance(actor, victim) > radius:
                continue
            if pvp:
                if game._is_enemy_locked(actor, victim) and game._has_los_locked(actor, victim):
                    game._damage_locked(actor, victim, self.amount, effect["school"], skill["id"])
            else:
                game._damage_enemy_locked(actor, victim, self.amount, effect["school"],
                                          skill["threatMultiplier"], skill["id"])
