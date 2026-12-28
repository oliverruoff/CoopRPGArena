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
        step = min(effect["speed"] * dt, self.remaining, max(0, distance - effect["stopDistance"]))
        actor.x += dx * step / distance
        actor.z += dz * step / distance
        self.remaining -= step
