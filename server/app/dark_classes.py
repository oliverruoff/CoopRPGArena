"""Shared mechanics for the two dark classes. All combat runs under the match lock."""
import math
from dataclasses import dataclass


from . import combat_stats, motion
from .casting import stop_cast


@dataclass
class Demon:
    x: float
    z: float
    y: float
    facing: float
    speed: float = 0
    moving: bool = False


@dataclass
class Bond:
    demon: Demon | None = None
    presence: str | None = None
    pet: str | None = None
    attack_at: float = 0

    def mitigate(self, damage):
        if self.pet == "warden":
            return damage * .90
        return damage

    def buffs(self, owner):
        if not self.presence:
            return []
        ability = f"deathknight_{self.presence}_presence"
        return [dict(id=f"{owner}:{ability}", abilityId=ability, sourceId=owner, kind="buff",
                     duration=None, remaining=None, permanent=True, stacks=1)]

    def snapshot(self):
        if self.pet and self.demon:
            d = self.demon
            return {"pet": self.pet, "petPosition": dict(x=round(d.x, 3), y=round(d.y, 3), z=round(d.z, 3)),
                    "petFacing": round(d.facing, 4)}
        return {"presence": self.presence, "pet": self.pet} if self.presence or self.pet else {}


def begin_siphon(player, ability, now, cost):
    cast = player.casting
    effect = ability["effects"][0]
    cast.update(pulses=effect["ticks"], interval=cast["duration"] / effect["ticks"], startAt=now)
    player.resource -= cost
    player.cooldowns[ability["id"]] = now + ability["cooldown"] * (1 - player.stats.get("cooldownReduction", 0))


def shorten_siphon(player, damage, now):
    cast = player.casting
    if damage > 0 and cast and "pulses" in cast:
        cast["pulses"] -= 1
        cast["endAt"] -= cast["interval"]
        if cast["pulses"] <= 0:
            stop_cast(player, now)


def tick_siphon(game, player, now, pvp):
    cast = player.casting
    ability = game.abilities[cast["abilityId"]]
    target = (game.players if pvp else game.enemies).get(cast["targetId"])
    target_distance = game._distance if pvp else game._target_distance
    if (not target or target.hp <= 0 or target_distance(player, target) > ability["range"]
            or (pvp and (target.dead or target.disconnected_at is not None or not game._is_enemy_locked(player, target)
                         or now < target.stealth_until or not game._has_los_locked(player, target)))
            or (not pvp and game._line_of_sight_blocked_locked(player.x, player.z, target.x, target.z))):
        stop_cast(player, now)
        return
    effect = ability["effects"][0]
    scaling = effect["scaling"]
    amount = (effect["amount"] + player.stats[scaling["stat"]] * scaling["coefficient"]) / effect["ticks"]
    # Keep the original pulse schedule when damage cuts time off the tail.
    while cast["pulses"] and now + 1e-6 >= cast["endAt"] - (cast["pulses"] - 1) * cast["interval"]:
        apply(game, player, [target], ability["id"], effect, amount, now, pvp)
        cast["pulses"] -= 1
        if not cast["pulses"] or target.hp <= 0:
            stop_cast(player, now)
            break


def restore(game, player, amount, ability, pvp, school="shadow"):
    healed = min(player.stats["maxHealth"] - player.hp, amount) if pvp else game._heal_amount_locked(player, amount)
    if healed <= 0:
        return
    player.hp += healed
    combat_stats.credit_healing(player, player, healed)
    if not pvp:
        game._healing_threat_locked(player, healed)
    game._emit_locked({"type": "heal", "sourceId": player.id, "targetId": player.id,
                       "amount": round(healed, 1), "school": school, "abilityId": ability})


def on_swing(player, enemy, damage, now):
    if damage > 0 and player.bond.presence == "plague" and enemy.hp > 0:
        # Distinct swings stack. The hit has already passed armour, shields and PvP scaling.
        enemy.dots.append(dict(sourceId=player.id, abilityId="deathknight_plague_presence",
                               school="poison", amount=damage*.1, nextTick=now+1,
                               endAt=now+3.5, tickInterval=1, threatMultiplier=1, ticks=3))


def formation(player, imp):
    a = player.facing
    back, side = (.95, .75) if imp else (1.45, -1.65)
    return (player.x - back * math.sin(a) + side * math.cos(a),
            player.z - back * math.cos(a) - side * math.sin(a))


def summon_damage(player, attack):
    scaling = attack["scaling"]
    return attack["amount"] + player.stats[scaling["stat"]] * scaling["coefficient"]


def companion_course(game, pet, x, z, pvp):
    # Brake at a reachable formation offset even when the owner stands
    # against a wall. Using the old distance would overshoot every tick.
    if not pvp and game.wave_event and game.wave_event.floor and game.wave_event.floor.paths:
        x, z = game.wave_event.floor.paths.destination(x, z)
        dx, dz = game._approach_direction(pet, x, z)
    else:
        dx, dz = x - pet.x, z - pet.z
    return math.hypot(x - pet.x, z - pet.z), math.atan2(dx, dz)


def tick_demon(game, player, now, pvp, dt=.05):
    bond = player.bond
    pet = bond.demon
    if not pet or not bond.pet or player.dead:
        return
    imp = bond.pet == "imp"
    reach = 15 if imp else 5
    enemies = game.players if pvp else game.enemies
    target_distance = game._distance if pvp else game._target_distance

    def hostile(t):
        if not pvp and t.signature and t.signature.blocked(game, player, "warlock_summon_" + bond.pet):
            return False
        return t.hp > 0 and (not pvp or (
            not t.dead and not t.spectator and not t.surrendered and t.disconnected_at is None
            and now >= t.stealth_until and game._is_enemy_locked(player, t)))

    def visible(t):
        if pvp:
            return game._has_los_locked(pet, t)
        return not game._line_of_sight_blocked_locked(pet.x, pet.z, t.x, t.z)

    active = pvp or game.wave["state"] == "active"
    target = enemies.get(player.target_id) if active else None
    if target and not hostile(target):
        target = None
    # A selected enemy reserves the attack even when temporarily out of reach.
    if active and not target and now >= bond.attack_at:
        # In a raid, wait for a pull before assisting without an explicit target.
        target = min((t for t in enemies.values() if hostile(t) and (pvp or not game.manual_pulls or t.alerted)
                      and target_distance(pet, t) <= reach and visible(t)),
                     key=lambda t: target_distance(pet, t), default=None)

    gap = game._distance(pet, player)
    x, z = formation(player, imp)
    if target and target_distance(player, target) <= reach + 9 and visible(target):
        # Keep formation until the firing line would fall outside attack range.
        dx, dz = x - target.x, z - target.z
        radius = 0 if pvp else target.hit_radius
        factor = min(1, (reach + radius - .65) / max(.01, math.hypot(dx, dz)))
        x, z = target.x + dx * factor, target.z + dz * factor
    # Keep a clear silhouette even when the target is just inside the leash.
    spacing = .8 if imp else 1.65
    if math.hypot(x-player.x, z-player.z) < spacing:
        a = math.atan2(target.x-player.x, target.z-player.z) if target else player.facing
        x, z = player.x + math.sin(a)*spacing, player.z + math.cos(a)*spacing
    if pvp and game.bg and (not target or target_distance(player, target) > reach + 9):
        x, z = game.bg.follow_owner(game, player, pet, x, z)
    distance, heading = companion_course(game, pet, x, z, pvp)
    # Rest within a loose formation. Let the owner take the first few steps,
    # then accelerate and brake independently instead of matching input.
    if distance > (.13 if pet.moving else .88) or (target and target_distance(pet, target) > reach):
        pet.moving = True
        pet.facing = heading
        top = 6.7 if imp else 5.9
        speed = min(top + max(0, gap-3)*.65, 10, math.sqrt(25 * distance))
        if pvp and game.bg and gap > 3 and not target:
            speed = max(speed, player.move_speed * 1.1)
        pet.speed += (speed-pet.speed) * (1-math.exp(-dt*(6 if imp else 4.8)))
        step = min(distance, dt * pet.speed)
        displace(game, pet, pet.facing, step, pvp)
    else:
        pet.speed = 0
        pet.moving = False
        pet.facing = player.facing
    if pvp:
        game._resolve_arena_position_locked(pet, dt, pet.x, pet.z)
    if not target or target_distance(pet, target) > reach or not visible(target):
        return
    if distance < .25 or now >= bond.attack_at:
        pet.facing = math.atan2(target.x - pet.x, target.z - pet.z)
    if now < bond.attack_at:
        return
    ability = "warlock_summon_" + bond.pet
    attack = game.abilities[ability]["summonAttack"]
    bond.attack_at = now + attack["interval"]
    amount = summon_damage(player, attack)
    if pvp:
        game._damage_locked(player, target, amount, attack["school"], ability)
    else:
        game._damage_enemy_locked(player, target, amount, attack["school"], .7, ability)


def displace(game, victim, angle, distance, pvp, *, now=None):
    # Short steps keep pillars and the bridge surface authoritative.
    previous_y = victim.y if pvp else 0
    steps = max(1, math.ceil(distance / .25))
    for _ in range(steps):
        x, z = victim.x, victim.z
        victim.x += math.sin(angle) * distance / steps
        victim.z += math.cos(angle) * distance / steps
        if pvp:
            game._resolve_arena_position_locked(victim, 0, x, z)
        else:
            game._push_out_of_map_objects_locked(victim)
            game._clamp_actor_to_arena_locked(victim)
            game._push_out_of_map_objects_locked(victim)
    if pvp and now is not None:
        motion.leave_ledge(victim, now, previous_y)


def flee(game, victim, now, dt, pvp):
    if now < victim.fear_until:
        victim.facing = victim.fear_angle
        displace(game, victim, victim.facing, dt * 3.2, pvp, now=now)


def set_presence(game, player, presence, pvp):
    player.bond.presence = presence
    if pvp:
        game._rebuild_stats_locked(player)
    else:
        effect = game.abilities["deathknight_frost_presence"]["effects"][0] if presence == "frost" else None
        game._set_stance_stats_locked(player, effect)


def apply(game, source, enemies, ability, effect, amount, now, pvp):
    kind = effect["type"]
    if kind == "presence":
        set_presence(game, source, effect["form"], pvp)
    elif kind == "summon":
        source.battle.summons[:] = [s for s in source.battle.summons if s.kind != "succubus"]
        source.bond.pet = effect["pet"]
        source.bond.demon = Demon(source.x, source.z, source.y if pvp else 0, source.facing)
        x, z = formation(source, source.bond.pet == "imp")
        displace(game, source.bond.demon, math.atan2(x-source.x, z-source.z), math.hypot(x-source.x, z-source.z), pvp)
        source.bond.attack_at = now + .45
    elif kind in ("fear", "grip", "harvest", "siphon"):
        for target in enemies:
            if target.hp <= 0 or (pvp and target.shield > 10000):
                continue
            if kind in ("fear", "grip"):
                duration = effect["duration"]
                angle = math.atan2(target.x-source.x, target.z-source.z)
                if pvp:
                    duration = game._stun_locked(source, target, ability, duration)
                    if not duration:
                        continue
                else:
                    stunned = game._stun_enemy_locked(source, target, ability, duration, now)
                    # Fear uses the stun timer. A separate pull still moves its target.
                    if kind == "fear" and not stunned:
                        continue
                if kind == "fear":
                    target.fear_until, target.fear_angle = now+duration, angle
                else:
                    target.fear_until = 0
                    distance = (math.hypot(target.x-source.x, target.z-source.z) if pvp
                                else game._target_distance(source, target))
                    game._emit_locked(dict(type="grip", sourceId=source.id, targetId=target.id,
                                           x=target.x, z=target.z, abilityId=ability))
                    displace(game, target, angle, min(0, 1.45-distance), pvp, now=now)
                continue
            if kind == "harvest":
                def consumed(d):
                    return d["sourceId"] == source.id and d["abilityId"] in ("warlock_corruption", "warlock_immolate")
                amount *= 1 + .65 * sum(consumed(d) and now < d["endAt"] for d in target.dots)
                target.dots[:] = [d for d in target.dots if not consumed(d)]
                target.active_effects[:] = [d for d in target.active_effects if not consumed(d)]
            before = target.hp
            if pvp:
                game._damage_locked(source, target, amount, "shadow", ability)
            else:
                game._damage_enemy_locked(source, target, amount, "shadow", .85, ability)
            if kind == "siphon":
                restore(game, source, .6 * (before-target.hp), ability, pvp)
    else:
        return False
    return True
