"""Short-lived power-ups dropped by regular packs in Endless Waves."""
import random
from dataclasses import dataclass

from . import combat_stats, tactics

DURATIONS = {"fury": 5, "aegis": 10, "haste": 10, "renewal": 10, "storm": 10, "frost": 10}
LIFETIME = 25
REACH = 1.4


@dataclass
class Buff:
    until: float
    next_at: float = 0


@dataclass
class Drop:
    id: str
    kind: str
    x: float
    z: float
    spawned: float


def active(player, kind, now):
    buff = player.wave_buffs.get(kind)
    return buff is not None and now < buff.until


def buffs(player, now):
    return [dict(kind=kind, remaining=round(b.until - now, 3), duration=DURATIONS[kind])
            for kind, b in player.wave_buffs.items() if b.until > now]


class Pickups:
    def __init__(self):
        # A separate stream keeps loot rolls independent of critical strikes.
        self.rng = random.Random()
        self.serial = 0
        self.drops: list[Drop] = []
        self.kills_left = 0
        self.last_wave = -1

    def reset(self, game):
        self.drops.clear()
        self.kills_left = 0
        self.last_wave = -1
        for player in game.players.values():
            player.wave_buffs.clear()

    def begin(self, game):
        self.kills_left = 0
        if (game.wave["boss"] or game.duel or len(game.enemies) < 2
                or game.wave["number"] <= self.last_wave + 1):
            return
        if self.rng.random() < 1 / 3:
            self.kills_left = self.rng.randint(1, min(3, len(game.enemies) - 1))

    def on_kill(self, game, enemy, now):
        if not self.kills_left:
            return
        self.kills_left -= 1
        if not self.kills_left and game.enemies:
            self.last_wave = game.wave["number"]
            self.spawn(self.rng.choice(tuple(DURATIONS)), enemy.x, enemy.z, now)

    def spawn(self, kind, x, z, now):
        self.serial += 1
        drop = Drop(f"pickup_{self.serial}", kind, x, z, now)
        self.drops.append(drop)
        return drop.id

    def snapshot(self, now):
        return [dict(id=d.id, kind=d.kind, x=round(d.x, 2), z=round(d.z, 2),
                     remaining=round(d.spawned + LIFETIME - now, 3))
                for d in self.drops if now < d.spawned + LIFETIME]

    def tick(self, game, now):
        eligible = []
        for p in game.players.values():
            if p.dead:
                p.wave_buffs.clear()
            elif game._is_present_locked(p) and not p.is_bot:
                eligible.append(p)
        for drop in self.drops[:]:
            if now >= drop.spawned + LIFETIME:
                self.drops.remove(drop)
                continue
            if now < drop.spawned + .45:
                continue
            nearby = (p for p in eligible if game._distance(p, drop) <= REACH
                      and not game._line_of_sight_blocked_locked(p.x, p.z, drop.x, drop.z))
            player = min(nearby, key=lambda p: game._distance(p, drop), default=None)
            if player:
                self.drops.remove(drop)
                kind = drop.kind
                player.wave_buffs[kind] = Buff(now + DURATIONS[kind], now)
                game._emit_locked(dict(type="pickup", targetId=player.id, kind=kind, x=drop.x, z=drop.z))
        for p in eligible:
            for kind, buff in list(p.wave_buffs.items()):
                if now >= buff.until:
                    del p.wave_buffs[kind]
                elif now >= buff.next_at and kind in ("renewal", "frost"):
                    buff.next_at += 1
                    if kind == "renewal":
                        healed = max(0, game._heal_amount_locked(p, p.stats["maxHealth"] * .06))
                        if healed:
                            p.hp += healed
                            combat_stats.credit_healing(p, p, healed)
                            if not game.duel:
                                game._healing_threat_locked(p, healed)
                            game._emit_locked(dict(type="heal", sourceId=p.id, targetId=p.id,
                                                   abilityId="wave_renewal", amount=round(healed, 1), school="nature"))
                    else:
                        game._emit_locked(dict(type="wave_frost", sourceId=p.id, x=p.x, z=p.z, radius=7))
                        for foe in game.enemies.values():
                            if (game._distance(p, foe) <= 7 and not tactics.protected(foe, now)
                                    and not tactics.active(foe, tactics.FREEDOM, now)
                                    and not game._line_of_sight_blocked_locked(p.x, p.z, foe.x, foe.z)):
                                tactics.add_slow(foe, .6, min(1.05, buff.until - now), now)


def chain(game, player, target, raw, now):
    """Trigger at most once per 650 ms, including AoE and periodic hits."""
    storm = player.wave_buffs.get("storm")
    if not storm or now < storm.next_at or now >= storm.until or raw <= 0:
        return
    storm.next_at = now + .65
    seen = {target.id}
    for _ in range(2):
        choices = (e for e in game.enemies.values() if e.id not in seen and e.hp > 0
                   and not tactics.protected(e, now) and game._distance(target, e) <= 8
                   and not game._line_of_sight_blocked_locked(target.x, target.z, e.x, e.z))
        next_enemy = min(choices, key=lambda e: game._distance(target, e), default=None)
        if not next_enemy:
            break
        game._emit_locked(dict(type="wave_bolt", sourceId=player.id, targetId=next_enemy.id, chainFromId=target.id))
        seen.add(next_enemy.id)
        raw *= .65
        if game.duel:
            game.duel._damage_locked(player, next_enemy, raw, "lightning", "wave_storm")
        else:
            game._damage_enemy_locked(player, next_enemy, raw, "lightning", 1, "wave_storm")
        target = next_enemy
