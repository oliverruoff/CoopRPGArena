"""Mounts, respawn waves, buffs and pet tracking shared by battlegrounds."""
from __future__ import annotations

import math
from dataclasses import dataclass

from . import tactics
from .casting import stop_cast
from .inputs import is_moving

TEAMS = ("blue", "red")
CASTERS = frozenset(("mage", "priest", "warlock", "shaman", "druid"))
SPELL_REACH = 1.12
WAVE = 30
FLAG_REACH = 5
VIEW_DISTANCE = 120
RESTORATION = "emberfall_restoration"
BERSERK = "emberfall_berserk"
WARHORSE = "emberfall_warhorse"
SADDLE_SECONDS = 2.
DISMOUNT_FRACTION = .20
BONUSES = {  # active seconds, respawn seconds
    "speed": (10, 150),
    "restoration": (10, 20),
    "berserk": (60, 120),
}
CALLSIGNS = {
    "blue": ("Aliselle", "Thornward", "Kestrel", "Fenwyn", "Duskwhisper", "Emric", "Linnet",
             "Valehart", "Sylven", "Ashlight", "Solmere", "Iona", "Dawnarrow", "Whitespire", "Skylark"),
    "red": ("Korvik", "Ashfang", "Thraz", "Emberhide", "Dreka", "Brimscar", "Rukhar",
            "Korga", "Cindermaw", "Mornak", "Varesh", "Sootbane", "Wildtalon", "Orskar", "Bracken"),
}


def spell_book(abilities):
    """Build once from balanced PvP spells. Pets, area radii and movement stay unchanged."""
    catalog = abilities.copy()
    for key, spell in abilities.items():
        hero, target = spell["classId"], spell["targetType"]
        if hero not in CASTERS and not (hero == "paladin" and target == "ally"):
            continue
        if (target not in ("ground", "ally", "enemy") or spell["range"] <= 3
                or any(effect["type"] == "pull_ally" for effect in spell["effects"])):
            continue
        catalog[key] = dict(spell, range=round(spell["range"] * SPELL_REACH, 2))
    return catalog


@dataclass
class Point:
    x: float
    y: float
    z: float

    def follow(self, actor):
        self.x, self.y, self.z = actor.x, actor.y, actor.z

    def position(self):
        return dict(x=round(self.x, 2), y=round(self.y, 2), z=round(self.z, 2))


@dataclass
class Pickup(Point):
    kind: str
    ready_at: float = 0

    def snapshot(self, now):
        return dict(kind=self.kind, remaining=max(0, round(self.ready_at - now, 1)), **self.position())

    def collect(self, game, player, now):
        key = "emberfall_" + self.kind
        duration, respawn = BONUSES[self.kind]
        self.ready_at = now + respawn
        if self.kind == "speed":
            tactics.apply_stats(game, player, player, key, {"moveSpeed": 2}, duration, now, True)
        else:
            if self.kind == "restoration":
                player.hots[:] = [hot for hot in player.hots if hot["abilityId"] != key]
                player.hots.append(dict(abilityId=key, sourceId=player.id, nextTick=now + 1,
                                        endAt=now + duration, ticksLeft=duration, fraction=.10,
                                        mana=game.classes[player.class_id]["resourceType"] == "mana"))
            game._status_locked(player, player, key, "buff", duration)
        game._emit_locked(dict(type="pickup", kind=self.kind, sourceId=player.id, targetId=player.id,
                               abilityId=key, **self.position()))


def spawn_at(game, player, index, point):
    facing = -1 if player.team == "blue" else 1
    column = (0, -1, 1, -2, 2)[index % 5]
    player.x = point.x + column * 1.8
    player.z = point.z - facing * (index // 5 % 4) * 1.8
    player.y = game._surface_height_locked(player.x, player.z, point.y)
    player.facing = math.pi if player.team == "blue" else 0


def immune(player, now):
    return player.shield > 10000 and now < player.shield_until


class Battleground:
    def __init__(self):
        self.scores = dict.fromkeys(TEAMS, 0)
        self.flags = {}
        self.pickups = []
        self.wave = 0
        self.finished_at = None
        self.routes = {}  # Per-bot paths are invalid after a death or rematch.
        self.trails = {}

    def snapshot(self, now, elapsed):
        return dict(scores=self.scores.copy(), flags=[f.snapshot(now) for f in self.flags.values()],
                    pickups=[p.snapshot(now) for p in self.pickups],
                    respawnIn=math.ceil(WAVE - elapsed % WAVE))

    def carried(self, player):
        return next((f for f in self.flags.values() if f.carrier_id == player.id), None)

    def drop(self, game, player, now):
        """Only capture-the-flag maps have an objective to drop."""

    def toggle_mount(self, game, player, now):
        if player.dead or player.spectator or player.disconnected_at is not None:
            return
        if player.mounted:
            player.mount_health = 0
            return
        if player.casting and player.casting["abilityId"] == WARHORSE:
            stop_cast(player, now)
            return
        if self.carried(player):
            return game._reject_cast_locked(player, WARHORSE, "flag")
        if player.casting or player.charge:
            return game._reject_cast_locked(player, WARHORSE, "casting")
        if now < max(player.stun_until, player.fear_until):
            return game._reject_cast_locked(player, WARHORSE, "stunned")
        if tactics.silenced(player, now):
            return game._reject_cast_locked(player, WARHORSE, "silenced")
        if tactics.frozen(player, now):
            return game._reject_cast_locked(player, WARHORSE, "rooted")
        if is_moving(player.input) or now < player.jump_until:
            return game._reject_cast_locked(player, WARHORSE, "moving")
        player.casting = dict(abilityId=WARHORSE, name="Warhorse", startAt=now, endAt=now + SADDLE_SECONDS,
                              duration=SADDLE_SECONDS, swingFrom=max(now, game.gates_open_at or 0))

    def finish_mount(self, game, player, now):
        if (self.carried(player) or is_moving(player.input) or tactics.frozen(player, now)
                or now < max(player.stun_until, player.fear_until, player.jump_until)):
            return
        if player.shapeshift_form:
            tactics.cancel_buff(game, player, f"druid_{player.shapeshift_form}_form", now, True)
        if now < player.stealth_until:
            tactics.cancel_buff(game, player, "rogue_vanish", now, True)
        player.mount_health = DISMOUNT_FRACTION * player.stats["maxHealth"]

    def follow_owner(self, game, owner, pet, x, z):
        """Follow recent footsteps when a corner cuts off a companion's direct path."""
        distance = game._distance(owner, pet)
        if distance > 25:
            # Recover a pet stranded on another level by a drop or teleport.
            pet.x, pet.y, pet.z = owner.x, owner.y, owner.z
        elif distance > 2 and not game._has_los_locked(owner, pet):
            for point in reversed(self.trails.get(owner.id, ())):
                if game._distance(pet, point) > .6 and game._has_los_locked(pet, point):
                    return point.x, point.z
        return x, z

    def _tick_revivals(self, game, now):
        for owner in game.players.values():
            if owner.bond.demon or owner.battle.summons:
                trail = self.trails.setdefault(owner.id, [])
                if not trail or game._distance(owner, trail[-1]) >= 1.5:
                    trail.append(Point(owner.x, owner.y, owner.z))
                    del trail[:-18]
            else:
                self.trails.pop(owner.id, None)
        wave = int(game._arena_elapsed(now) // WAVE)
        if wave > self.wave:
            self.wave = wave
            slots = dict.fromkeys(TEAMS, 0)
            for p in game.players.values():
                if p.dead and not p.surrendered and not p.spectator and p.disconnected_at is None:
                    self.spawn(game, p, slots[p.team], graveyard=True)
                    slots[p.team] += 1
                    p.dead = False
                    p.death_recap.clear()
                    p.hp = p.stats["maxHealth"]
                    p.resource = p.stats["maxResource"] if game.classes[p.class_id]["startingResource"] else 0
                    p.auto_attack_at = now + p.stats["autoAttackInterval"]
                    game._emit_locked(dict(type="revive", sourceId=p.id, targetId=p.id, amount=round(p.hp, 1)))

    def _tick_pickups(self, game, now):
        for pickup in self.pickups:
            if pickup.ready_at > now:
                continue
            for player in game.players.values():
                if (not player.dead and not player.spectator and player.disconnected_at is None
                        and game._distance(player, pickup) <= 3 and game._has_los_locked(player, pickup)):
                    pickup.collect(game, player, now)
                    break
