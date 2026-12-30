"""Player-facing actions and status presentation for Naxxramas."""
import math
import time

from . import bots, tactics
from .naxx_attacks import LANES
from .naxx_data import FAERLINA, GLUTH, KEL, LOATHEB, MAEXXNA, RAZUVIOUS, RIDER_NAMES, THADDIUS, npc

DISPELS = (
    "boss_nx_plague", "boss_nx_chains", "boss_nx_necrotic", "nx_fear", "nx_scream", "nx_mark",
    "boss_nx_drain", "nx_curse", "nx_freeze", "nx_flay", "nx_bite", "nx_poison", "nx_decay",
    "nx_sludge", "nx_acid", "nx_acid_rain", "boss_nx_venom", "nx_pounce", "nx_web",
)
CONTROL = ("nx_fear", "nx_scream", "boss_nx_chains", "nx_dive", "boss_nx_spray", "boss_nx_blast", "boss_nx_icebolt")
ACTIONS = {"dispel": "Dispel", "embrace": "Widow's Embrace", "tranquilize": "Tranquilizing Shot",
           "wall": "Shield Wall", "interrupt": "Interrupt"}
STATUS = {
    "nx_bloom": "Fungal Bloom", "nx_spent": "Exhaustion", "nx_wall": "Shield Wall",
    "nx_corrupted": "Corrupted Mind", "nx_frenzy": "Frenzy", "nx_ward": "Nature Ward",
    "nx_positive": "+ Positive · west", "nx_negative": "− Negative · east", "nx_wrap": "Web Wrap",
    **{f"nx_mark_{unit}": "Mark of " + name for unit, name in RIDER_NAMES.items()},
}


class NaxxActions:
    def _living(self):
        return [p for p in self.players.values() if not p.dead and self._is_present_locked(p)]

    def _status(self, actor, source, key, duration, now, *, buff=False, stacks=1, speed=1):
        self._upsert_active_effect_locked(actor, source.id, key, "buff" if buff else "debuff", duration, now)
        actor.active_effects[-1].update(stacks=stacks, speedFactor=speed)
        if key in CONTROL:
            self._interrupt_movement_locked(actor)
            actor.charge = None

    @staticmethod
    def _sign(player, now):
        if tactics.active(player, "nx_positive", now):
            return 1
        return -1 if tactics.active(player, "nx_negative", now) else 0

    @staticmethod
    def _remove(actor, key):
        actor.active_effects[:] = [e for e in actor.active_effects if e["abilityId"] != key]
        actor.dots[:] = [d for d in actor.dots if d["abilityId"] != key]

    def _control_movement_locked(self, player, now, dt):
        for key in CONTROL:
            effect = tactics.active(player, key, now)
            if not effect:
                continue
            source = self.enemies.get(effect["sourceId"])
            if source and key in ("nx_fear", "nx_scream", "boss_nx_chains"):
                direction = 1 if key == "boss_nx_chains" else -1
                step = direction * min(1., dt * 3 / max(.1, self._distance(source, player)))
                player.x += step * (source.x - player.x)
                player.z += step * (source.z - player.z)
                self._push_out_of_map_objects_locked(player)
                self._clamp_actor_to_arena_locked(player)
            return True
        # Roots stop walking but leave the ordinary swing and cast loop alive.
        # A solo melee hero must be able to break their own cocoon.
        if tactics.active(player, "nx_wrap", now) or tactics.active(player, "nx_freeze", now):
            player.input = {}
            player.direction = player.charge = None
        return False

    def _cast_ability_locked(self, player, slot, ground_position=None):
        now = time.monotonic()
        if not any(tactics.active(player, key, now) for key in CONTROL + ("nx_charge",)):
            super()._cast_ability_locked(player, slot, ground_position)

    def _player_dict(self, player, now):
        state = super()._player_dict(player, now)
        state["feared"] = any(tactics.active(player, key, now) for key in ("nx_scream", "nx_fear"))
        return state

    def _finish_cast_locked(self, player, ability_id, target_id, started_cast=False):
        now = time.monotonic()
        boss = self._boss()
        direct = (boss and boss.type == LOATHEB and boss.alerted and
                  any(e["type"] in ("heal", "heal_percent") for e in self.abilities[ability_id]["effects"]))
        if direct and tactics.active(player, "nx_corrupted", now):
            return self._reject_cast_locked(player, ability_id, "cooldown")
        previous = player.cooldowns.get(ability_id)
        super()._finish_cast_locked(player, ability_id, target_id, started_cast)
        if direct and boss.id in self.enemies and player.cooldowns.get(ability_id) != previous:
            self._status(player, boss, "nx_corrupted", 60, now)

    def _heal_amount_locked(self, player, amount):
        now = time.monotonic()
        if tactics.active(player, "boss_nx_necrotic", now) or tactics.active(player, "nx_curse", now):
            amount *= .25
        if tactics.active(player, "nx_mortal", now):
            amount *= .5
        if wound := tactics.active(player, "boss_nx_wound", now):
            amount *= 1 - .25 * wound["stacks"]
        return super()._heal_amount_locked(player, amount)

    def _counter(self, player, now):
        if (self.match_state != "running" or self.stage not in ("trash", "boss") or player.dead
                or not self._is_present_locked(player) or not player.class_id
                or any(tactics.active(player, key, now) for key in CONTROL)):
            return None

        def reachable(actor):
            return (self._target_distance(player, actor) <= 22 and
                    not self._line_of_sight_blocked_locked(player.x, player.z, actor.x, actor.z))

        boss = self._boss()
        if boss and boss.alerted:
            spell = (boss.casting or {}).get("abilityId")
            if boss.type == KEL and spell == "boss_nx_frostbolt" and reachable(boss):
                return "interrupt", boss, spell
            if (boss.type == GLUTH and player.class_id == "hunter" and reachable(boss)
                    and tactics.active(boss, "nx_frenzy", now)):
                return "tranquilize", boss, "nx_frenzy"
            if boss.type == FAERLINA and tactics.active(boss, "nx_frenzy", now):
                for guard in self.enemies.values():
                    if guard.type == npc(16506) and reachable(guard) and self._distance(boss, guard) < 14:
                        return "embrace", guard, "nx_frenzy"
            if boss.type == RAZUVIOUS and spell == "boss_nx_strike" and not tactics.active(boss, "nx_wall", now):
                for guard in self.enemies.values():
                    if guard.type == npc(16803) and reachable(guard) and not tactics.active(guard, "nx_spent", now):
                        return "wall", guard, "nx_wall"

        for ally in (self.players.get(player.ally_target_id), player, *self._living()):
            if not ally or ally.dead or not self._is_present_locked(ally) or not ally.active_effects or not reachable(ally):
                continue
            for key in DISPELS:
                if tactics.active(ally, key, now):
                    return "dispel", ally, key
        return None

    def _use_counter_locked(self, player, now, action):
        kind, target, key = action
        if now < player.cooldowns.get("nx_counter", 0):
            return
        if kind == "embrace":
            self._remove(self._boss(), key)
            self._kill_enemy_locked(target.id)
        elif kind == "wall":
            self._status(target, target, "nx_spent", 30, now)
            self._status(self._boss(), target, key, 6, now)
        elif kind == "interrupt":
            self._interrupt_enemy_locked(target, "interrupted")
        else:
            self._remove(target, key)
        player.cooldowns["nx_counter"] = now + (5 if kind == "dispel" else 8)
        self._emit_locked(dict(type="status", sourceId=player.id, targetId=target.id,
                               abilityId="nx_" + kind, status=kind))

    def _dodge_boss_locked(self, bot, now):
        if bot.dead or bot.charge or now < bot.think_at:
            return
        # A raid-wide shout or breath can only be dodged using actual cover.
        # Straight-line evasion would send every companion away from the pillars.
        for effect in self.ground_effects:
            if not effect.get("telegraph"):
                continue
            key = effect["abilityId"]
            if key in ("boss_nx_breath", "boss_nx_shout"):
                x, z = effect["x"], effect["z"]
                if self._line_of_sight_blocked_locked(x, z, bot.x, bot.z):
                    bots.steer(bot, 0, 0)
                    bot.think_at = now + .1
                    return
                candidates = []
                for obj in self.map_objects:
                    dx, dz = obj["x"] - x, obj["z"] - z
                    scale = (obj["radius"] + 1.2) / max(.1, math.hypot(dx, dz))
                    candidates.append((obj["x"] + dx * scale, obj["z"] + dz * scale))
                tx, tz = min(candidates, key=lambda p: math.hypot(p[0]-bot.x, p[1]-bot.z))
            elif key == "boss_nx_dance":
                blocked = {e["x"] for e in self.ground_effects if e.get("abilityId") == key}
                tx = next(x for x in LANES if x not in blocked)
                tz = max(-9, min(9, bot.z))
                if abs(tx-bot.x) < 4:
                    bots.steer(bot, 0, 0)
                    bot.think_at = now + .1
                    return
            else:
                continue
            self._interrupt_movement_locked(bot)
            bots.steer(bot, *self._approach_direction(bot, tx, tz))
            bot.think_at = now + .1
            return
        super()._dodge_boss_locked(bot, now)

    def _tick_players_locked(self, now, dt):
        for bot in self.players.values():
            if bot.is_bot and now >= bot.cooldowns.get("nx_counter", 0) and (action := self._counter(bot, now)):
                if action[0] != "dispel" or bot.bot_role == "healer":
                    self._use_counter_locked(bot, now, action)
        super()._tick_players_locked(now, dt)

    async def handle_message(self, player_id, msg):
        if msg.get("type") != "raid_counter":
            return await super().handle_message(player_id, msg)
        async with self._lock:
            player = self.players.get(player_id)
            now = time.monotonic()
            if player and not player.is_bot and (action := self._counter(player, now)):
                if (action[0], action[1].id, action[2]) == (msg.get("kind"), msg.get("target"), msg.get("effect")):
                    self._use_counter_locked(player, now, action)

    def _personalize_locked(self, snapshot, player_id, include_static):
        snapshot = super()._personalize_locked(snapshot, player_id, include_static)
        player = self.players.get(player_id)
        now = time.monotonic()
        if player and (action := self._counter(player, now)):
            kind, target, key = action
            snapshot["raid"] = dict(snapshot["raid"], counter=dict(
                kind=kind, label=ACTIONS[kind], target=target.id, name=target.name, effect=key,
                remaining=round(max(0., player.cooldowns.get("nx_counter", 0) - now), 1)))
        if player and self.stage == "boss":
            if self.chamber.boss == THADDIUS and (sign := self._sign(player, now)):
                side = "+ POSITIVE · West" if sign > 0 else "− NEGATIVE · East"
                snapshot["raid"] = dict(snapshot["raid"], objective=side + " · Keep 7 m from opposites")
            elif self.chamber.boss == MAEXXNA and tactics.active(player, "nx_wrap", now):
                snapshot["raid"] = dict(snapshot["raid"], objective="Break the Web Wrap to escape")
            elif lock := tactics.active(player, "nx_corrupted", now):
                snapshot["raid"] = dict(snapshot["raid"], objective=f"Heals locked · {lock['endAt'] - now:.0f}s")
        if include_static:
            snapshot["raidSpells"] = {key: attack["name"] for key, attack in
                                      (self.guard_attacks | self.boss_attacks).items()} | STATUS
        return snapshot
