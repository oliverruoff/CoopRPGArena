"""Signature moves in Endless Waves, independent of the rotating attack patterns."""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from types import SimpleNamespace

from . import motion

FLIGHT = 9.
WARDEN_HEALTH = .14
MAX_SIGNATURE_DELAY = 5.25


@dataclass(kw_only=True)
class Toss(motion.Jump):
    """Geyser arc. Both the horizontal track and the impact use one destination."""
    source: str
    x: float
    z: float
    destination: tuple[float, float]

    def move(self, game, player, now):
        t = min(1., (now - self.start) / (player.jump_until - self.start))
        player.x = self.x + t * (self.destination[0] - self.x)
        player.z = self.z + t * (self.destination[1] - self.z)
        if t >= 1 or self.source not in game.enemies:
            stop_toss(game, player)


def stop_toss(game, player):
    if isinstance(player.jump, Toss):
        player.jump, player.jump_until = None, 0
        game._clamp_actor_to_arena_locked(player)
        game._push_out_of_map_objects_locked(player)


def release(game, enemy):
    if enemy.linked_to:
        if owner := game.enemies.get(enemy.linked_to):
            owner.signature.links.discard(enemy.id)
        return
    for p in game.players.values():
        if isinstance(p.jump, Toss) and p.jump.source == enemy.id:
            stop_toss(game, p)
        if p.target_id in enemy.signature.links:
            p.target_id = None
    # Forced encounter completion may bypass Heartwood's immunity.
    for link in enemy.signature.links:
        game.enemies.pop(link, None)
        game._remove_warnings_locked(link)


def accessible(game, x, z):
    """Resolve the actual landing or spawn point before painting any warnings."""
    point = SimpleNamespace(x=x, z=z)
    game._clamp_actor_to_arena_locked(point)
    game._push_out_of_map_objects_locked(point)
    game._clamp_actor_to_arena_locked(point)
    return point.x, point.z


def victims(game, boss, now):
    return [p for p in game.players.values() if game._is_present_locked(p) and not p.dead
            and not game._is_stealthed_locked(p, now) and not game._is_ice_blocked_locked(p, now)
            and (p.id == boss.target_id or boss.threat.get(p.id, 0) > 0
                 or game._enemy_can_see_locked(boss, p, now))]


def ranged(game, player, ability_id):
    """Check the delivery method. An arrow stays ranged at point-blank range."""
    if ability_id == "auto_attack":
        return player.stats["autoAttackRange"] > 2.5
    if ability_id in ("shaman_searing_totem", "mage_mirror_image", "druid_starfall",
                      "warlock_summon_imp", "wave_storm"):
        return True
    ability = game.abilities.get(ability_id, {})
    return (ability.get("range", 0) > 5 and ability.get("targetType") in ("unit", "enemy", "ground")
            and not any(e["type"] in ("charge", "backstep", "grip", "ground_impact")
                        for e in ability["effects"]))


@dataclass
class Signature:
    skill: str | None
    ready_at: float
    count: int = 0
    links: set[str] = field(default_factory=set)
    takeoff: float | None = None
    marks: dict[str, tuple[float, float]] = field(default_factory=dict)

    def resume(self, pause):
        self.ready_at += pause
        if self.takeoff is not None:
            self.takeoff += pause

    def snapshot(self, now):
        if self.links:
            return {"shielded": True}
        if self.takeoff is None:
            return {}
        age = now - self.takeoff
        t = max(0., min(age / .9, 1., (FLIGHT - age) / .72))
        return {"airborne": round(max(.001, t*t * (3 - 2*t)), 4)}

    def blocked(self, game, player, ability_id):
        return bool(self.links) or (self.takeoff is not None and not ranged(game, player, ability_id))

    def reject_cast(self, game, player, ability_id):
        if not self.blocked(game, player, ability_id):
            return False
        game._reject_cast_locked(player, ability_id, "immune" if self.links else "airborne")
        return True

    def advance(self, game, boss, now):
        """One-time health transitions can fire during an ordinary windup."""
        if self.count == 0:
            if boss.type == "thorn_king" and boss.hp <= .70 * boss.max_health:
                self.count += 1
                self.summon(game, boss, now)
            if (boss.type == "storm_drake" and boss.phase == 2
                    and boss.last_special != "boss_clock" and not game._boss_pattern_active_locked(boss)
                    and not any(e.get("sourceId") == "arena" for e in game.ground_effects)):
                self.count += 1
                self.takeoff = now
                game._emit_locked(dict(type="status", sourceId=boss.id, targetId=boss.id,
                                       abilityId="boss_dive", status="airborne", duration=FLIGHT))
        if self.takeoff is not None and now >= self.takeoff + FLIGHT:
            self.takeoff = None
            boss.attack_at = max(boss.attack_at, now + 1.4)
            boss.special_attack_at = max(boss.special_attack_at, now + 1.4)

    def summon(self, game, boss, now):
        # Scale the guards with party size and the twin penalty, preserving wave XP.
        for side in (-1, 1):
            angle = boss.facing + side * 1.18
            x, z = accessible(game, boss.x + 5*math.sin(angle), boss.z + 5*math.cos(angle))
            guard = game.spawn_enemy_locked("thornling", dict(x=x, z=z))
            guard.linked_to = boss.id
            guard.name = "Heartwood Guard"
            guard.elite = True
            guard.hp = guard.max_health = round(boss.max_health * WARDEN_HEALTH, 1)
            guard.damage, guard.xp = boss.damage * .33, 0
            guard.alerted, guard.target_id = True, boss.target_id
            guard.attack_at, guard.special_attack_at = now + 1.6, now + 5. + side
            self.links.add(guard.id)
        game._emit_locked(dict(type="status", sourceId=boss.id, targetId=boss.id,
                               abilityId="boss_heartwood", status="shielded"))

    def diving(self, game, boss, now):
        """Reserve the final approach for the drake. Do not cancel another cast."""
        if self.takeoff is None:
            return False
        attack = game.enemy_attacks["boss_dive"]
        remaining = self.takeoff + FLIGHT - now
        if remaining > attack["windup"] + 2.4:
            return False
        if remaining > attack["windup"]:
            # Keep flying towards the target while preventing a new windup
            # from spilling into the landing window.
            boss.attack_at = max(boss.attack_at, self.takeoff + FLIGHT)
            boss.special_attack_at = max(boss.special_attack_at, self.takeoff + FLIGHT)
            return False
        # Always allow the full warning time after a late simulation tick.
        target = game._enemy_target_locked(boss, now)
        if target:
            game._start_enemy_cast_locked(boss, target, "boss_dive", now, shapes=[dict(x=boss.x, z=boss.z)])
            if boss.casting:
                self.takeoff = boss.casting["endAt"] - FLIGHT
        return True

    def offer(self, game, boss, target, now):
        """Fill gaps in the rotation. Long twin patterns can starve a major move,
        so give it precedence if a full regular cycle has elapsed since it came due.
        """
        if not self.skill or now < self.ready_at or boss.last_special in ("boss_abyss", "boss_clock"):
            return
        if now >= boss.special_attack_at and now - self.ready_at < MAX_SIGNATURE_DELAY:
            return
        if game._boss_pattern_active_locked(except_boss=boss) or any(
                e.get("sourceId") == "arena" for e in game.ground_effects):
            return
        if game._line_of_sight_blocked_locked(boss.x, boss.z, target.x, target.z):
            return
        shapes = None
        if self.skill in ("boss_geyser", "boss_time_lock"):
            marked = victims(game, boss, now)
            if not marked:
                return
            shapes = [dict(x=p.x, z=p.z) for p in marked]
            if self.skill == "boss_time_lock":
                self.marks = {p.id: (p.x, p.z) for p in marked}
        elif self.skill == "boss_eclipse":
            # Stay within 4m of the centre so even a player at the opposite
            # wall can make the shelter on foot. Each cast shifts the shelter.
            angle = boss.facing + 2.4*self.count
            x, z = accessible(game, 4*math.sin(angle), 4*math.cos(angle))
            shapes = [dict(x=x, z=z)]
        game._start_enemy_cast_locked(boss, target, self.skill, now, shapes=shapes)
        if boss.casting:
            self.count += 1
            self.ready_at = now + game.enemy_attacks[self.skill]["cooldown"]

    def follow_up(self, game, boss, ability, hits, now):
        shapes = []
        target = None
        move = "boss_crash" if ability == "boss_geyser" else "boss_paradox"
        for p in game.players.values():
            if p.dead or not game._is_present_locked(p) or game._is_ice_blocked_locked(p, now):
                continue
            if ability == "boss_geyser":
                if p.id not in hits:
                    continue
                duration = game.enemy_attacks[move]["windup"]
                x, z = self.scatter(game, p, boss, shapes)
                # The vertical endpoint is ground level even when launched from a rock.
                base = motion.rock_height(p)
                lift = duration * motion.GRAVITY / 2 - base / duration
                p.jump = Toss(now, base, (0., 0.), lift, source=boss.id, x=p.x, z=p.z, destination=(x, z))
                p.jump_until = now + duration
                p.on_rock = None
            else:
                if p.id not in self.marks:
                    continue
                x, z = self.marks[p.id]
                p.jump, p.jump_until = None, 0
                p.x, p.z = x, z
                game._push_out_of_map_objects_locked(p, jumping=True)
            shapes.append(dict(x=x, z=z))
            target = p
            p.charge = None
            game._interrupt_movement_locked(p)
        self.marks.clear()
        if shapes:
            game._start_enemy_cast_locked(boss, target, move, now, shapes=shapes)

    def scatter(self, game, player, boss, shapes):
        """Fan nearby victims apart, favouring long throws onto clear floor."""
        angle = boss.facing + self.count*2.4 + len(shapes)*math.tau/3
        best_score = -math.inf
        for i in range(12):
            a = angle + i*math.tau/12
            x, z = accessible(game, player.x + 8*math.sin(a), player.z + 8*math.cos(a))
            gap = min((math.hypot(x-s["x"], z-s["z"]) for s in shapes), default=8.)
            score = min(gap, 6.) + min(8., math.hypot(x-player.x, z-player.z))
            if score >= 13.99:
                return x, z
            if score > best_score:
                best_score, best = score, (x, z)
        return best


def control(game, player, now, dt):
    if isinstance(player.jump, Toss):
        player.jump.move(game, player, now)
        return True
    if player.charge or player.jump or game._is_ice_blocked_locked(player, now):
        return False
    for zone in game.ground_effects:
        if zone.get("abilityId") == "boss_vortex" and zone["impactAt"] > now:
            dx, dz = zone["x"] - player.x, zone["z"] - player.z
            factor = min(1., dt*2.2/max(.001, math.hypot(dx, dz)))
            player.x += dx*factor
            player.z += dz*factor
    return False
