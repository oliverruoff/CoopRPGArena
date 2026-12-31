"""Cooperative sluices between wings of the raid."""

from dataclasses import dataclass
from math import hypot
from typing import TYPE_CHECKING, ClassVar

if TYPE_CHECKING:
    from .game import Player

# The spatial raids track completed runes separately from the active channel.
SEALS = {2: "Fang", 3: "Rain", 4: "Stone", 5: "Ash", 6: "Arcane", 7: "Flame", 8: "Magma"}
QUENCH_SECONDS = 2.0
ALTAR_Z = 17.


@dataclass
class SealRitual:
    names: ClassVar[dict[int, str]] = SEALS
    room: int = 0
    quenched: bool = False
    channeler: str | None = None
    started: float = 0.
    x: float = 0.
    z: float = 0.
    site: tuple[float, float] = (0., ALTAR_Z)

    @property
    def locked(self) -> bool:
        return self.room in self.names and not self.quenched

    def begin(self, player: "Player", now: float) -> None:
        if self.locked and self.channeler is None:
            self.channeler = player.id
            self.started = now
            self.x, self.z = player.x, player.z

    def tick(self, active: list["Player"], now: float) -> None:
        if not self.locked:
            return
        if self.channeler is None:
            # Walking into the pool is the alternative to the action button.
            for player in active:
                if hypot(player.x - self.site[0], player.z - self.site[1]) < 1.65:
                    self.begin(player, now)
                    break
            return
        owner = next((p for p in active if p.id == self.channeler), None)
        if not owner or hypot(owner.x - self.x, owner.z - self.z) > .5:
            self.channeler = None
        elif now - self.started >= QUENCH_SECONDS:
            self.quenched = True
            self.channeler = None

    def describe(self, at_gate: bool, now: float) -> dict:
        count = sum(room < self.room for room in self.names) + int(self.quenched)
        result = dict(count=count, total=len(self.names))
        if self.room in self.names and at_gate:
            result.update(name=self.names[self.room], locked=self.locked, actor=self.channeler,
                          duration=QUENCH_SECONDS, x=self.site[0], z=self.site[1],
                          progress=round(min(1., (now - self.started) / QUENCH_SECONDS), 3)
                          if self.channeler else float(self.quenched))
        return result
