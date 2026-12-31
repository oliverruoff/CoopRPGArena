"""Player-facing actions and status presentation for Naxxramas."""
import math
import time

from . import bots, tactics
from .encounters import danger_clearance
from .naxx_attacks import LANES
from .naxx_data import FAERLINA, GLUTH, KEL, LOATHEB, MAEXXNA, RAZUVIOUS, RIDER_NAMES, SAPPHIRON, THADDIUS, npc

DISPELS = (
    "boss_nx_plague", "boss_nx_chains", "boss_nx_necrotic", "nx_fear", "nx_scream", "nx_mark",
    "boss_nx_drain", "nx_curse", "nx_freeze", "nx_flay", "nx_bite", "nx_poison", "nx_decay",
    "nx_sludge", "nx_acid", "nx_acid_rain", "boss_nx_venom", "nx_pounce", "nx_web",
)
CONTROL = ("nx_fear", "nx_scream", "boss_nx_chains", "nx_dive", "boss_nx_spray", "boss_nx_blast", "boss_nx_icebolt")
ACTIONS = {"dispel": "Dispel", "embrace": "Widow's Embrace", "tranquilize": "Tranquilizing Shot",
           "wall": "Shield Wall", "interrupt": "Interrupt"}
CARRY = {
    "boss_nx_injection": "Mutating Injection · Leave the cloud at the wall",
    "boss_nx_mana": "Detonate Mana · Move 8 m away",
    "boss_nx_blast": "Frost Blast · Move 10 m away",
    "boss_nx_icebolt": "Icebolt · Spread out and make cover",
    "nx_plague_burst": "Curse · Dispel or move 7 m away",
    "boss_nx_hateful": "Hateful Strike · Use a defensive now",
    "boss_nx_strike": "Unbalancing Strike · Shield Wall now",
}
STATUS = {
    "nx_bloom": "Fungal Bloom", "nx_spent": "Exhaustion", "nx_wall": "Shield Wall",
    "nx_corrupted": "Corrupted Mind", "nx_frenzy": "Frenzy", "nx_ward": "Nature Ward",
    "nx_silenced": "Silenced", "nx_embrace": "Widow's Embrace", "nx_berserk": "Berserk",
    "nx_positive": "+ Positive · west", "nx_negative": "− Negative · east", "nx_wrap": "Web Wrap",
    **{f"nx_mark_{unit}": "Mark of " + name for unit, name in RIDER_NAMES.items()},
}


class NaxxActions:
    def _living(self):
        return [p for p in self.players.values() if not p.dead and self._is_present_locked(p)]

    @staticmethod
    def _frontline(player):
        # Build and stance determine the benefit for humans and companions
        # alike. Merely choosing a role in the lobby grants no hidden bonus.
        return (player.shapeshift_form == "bear" or player.bond.presence == "frost"
                or "warrior_taunting_blow" in player.ability_slots
                or "paladin_consecration" in player.ability_slots)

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
        if not any(tactics.active(player, key, now) for key in CONTROL + ("nx_charge", "nx_silenced")):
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
                or any(tactics.active(player, key, now) for key in CONTROL + ("nx_silenced",))):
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
            self._status(self._boss(), target, "nx_embrace", 10, now)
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

    def _seek_shelter(self, bot, now, x, z, *, preparing=False):
        if self._line_of_sight_blocked_locked(x, z, bot.x, bot.z):
            if not preparing:
                bots.steer(bot, 0, 0)
                bot.think_at = now + .1
            return
        candidates = []
        for obj in self.map_objects:
            if not obj.get("blocksSight") or "radius" not in obj:
                continue
            dx, dz = obj["x"] - x, obj["z"] - z
            scale = (obj["radius"] + .95) / max(.1, math.hypot(dx, dz))
            tx, tz = obj["x"] + dx * scale, obj["z"] + dz * scale
            distance = math.hypot(tx - bot.x, tz - bot.z)
            # A straight route to a slightly farther pillar can beat a detour
            # around the nearest one. An obstructed route is still usable.
            if self._line_of_sight_blocked_locked(bot.x, bot.z, tx, tz):
                distance += obj["radius"] * 1.5
            candidates.append((distance, tx, tz))
        if not candidates:
            return
        distance, tx, tz = min(candidates)
        if preparing and distance < 15:
            return
        self._interrupt_movement_locked(bot)
        bots.steer(bot, *self._approach_direction(bot, tx, tz))
        bot.think_at = now + .1

    def _prepare_frost_blast(self, bot, carrier, now):
        # A frozen healer cannot cast. Put an instant shield or HoT on the
        # marked player while the group is still in range and spreading out.
        skill = {"priest": "priest_barrier", "druid": "druid_rejuvenation",
                 "shaman": "shaman_riptide"}.get(bot.class_id)
        if not skill or bot.casting or now < max(bot.global_cooldown_until, bot.cooldowns.get(skill, 0)):
            return
        _, slots = tactics.action_bar(bot, self.form_skills)
        target = self.players.get(carrier)
        if not slots.get(skill) or not target or target.dead or (skill == "priest_barrier" and target.shield):
            return
        ability = self.abilities[skill]
        if (self._distance(bot, target) <= ability["range"] and tactics.can_see(self, bot, target, False)
                and bot.resource >= tactics.ability_cost(bot, ability) and self._ability_form_allowed_locked(bot, ability)):
            bot.ally_target_id = target.id
            self._cast_ability_locked(bot, slots[skill])

    def _dodge_boss_locked(self, bot, now):
        if bot.dead or bot.charge or now < bot.think_at:
            return
        # A raid-wide shout or breath can only be dodged using actual cover.
        # Straight-line evasion would send every companion away from the pillars.
        for effect in self.ground_effects:
            if not effect.get("telegraph"):
                continue
            key = effect["abilityId"]
            if key == "boss_nx_blast" and bot.bot_role == "healer":
                self._prepare_frost_blast(bot, effect.get("_carrier"), now)
            if key in ("boss_nx_breath", "boss_nx_shout"):
                self._seek_shelter(bot, now, effect["x"], effect["z"])
                return
            elif key == "boss_nx_wound" and danger_clearance(effect, bot.x, bot.z) < .6:
                # Move to the nearer flank before healing reduction stacks.
                # Stay close enough to keep building threat on Gluth.
                nx, nz, mx, mz = effect["cone"]
                dx, dz = bot.x - effect["x"], bot.z - effect["z"]
                if dx * mx + dz * mz > dx * nx + dz * nz:
                    nx, nz = mx, mz
                tx, tz = bot.x + 2 * nx, bot.z + 2 * nz
            elif key == "boss_nx_dance":
                blocked = {e["_lane"] for e in self.ground_effects if e.get("abilityId") == key}
                tx = next(x for x in LANES if x not in blocked)
                tz = max(-9, min(9, bot.z))
                if abs(tx-bot.x) < 4:
                    bots.steer(bot, 0, 0)
                    bot.think_at = now + .1
                    return
            elif key in CARRY and effect.get("_carrier") == bot.id and not effect.get("_targetOnly"):
                # Choose a short, clear route away from the party. Travel
                # farther with Injection to keep the centre usable afterwards.
                friends = [p for p in self._living() if p != bot]
                if not friends:
                    continue
                radius = effect["radius"] + 1
                if (all(self._distance(p, bot) >= radius for p in friends)
                        and (key != "boss_nx_injection" or math.hypot(bot.x, bot.z) >= 17)):
                    bots.steer(bot, 0, 0)
                    bot.think_at = now + .1
                    return
                destinations = []
                step = min(9, max(2, 5 * (effect["impactAt"] - now)))
                for dx, dz in bots.DIRECTIONS:
                    x, z = bot.x + dx * step, bot.z + dz * step
                    if math.hypot(x, z) > 21 or self._line_of_sight_blocked_locked(bot.x, bot.z, x, z):
                        continue
                    clearance = min(math.hypot(p.x - x, p.z - z) for p in friends)
                    destinations.append((clearance, x, z))
                if not destinations:
                    continue
                _, tx, tz = max(destinations)
            elif key == "boss_nx_blast" and danger_clearance(effect, bot.x, bot.z) < .6:
                # The last-second generic dodge cannot cover a 10 m radius.
                dx, dz = bot.x - effect["x"], bot.z - effect["z"]
                if not dx and not dz:
                    dx = 1
                tx, tz = bot.x + dx, bot.z + dz
            elif key == "nx_charge_arc" and (sign := self._sign(bot, now)):
                # Keep fighters of the same sign together on opposite flanks.
                if -bot.x * sign >= 4:
                    continue
                tx, tz = -5 * sign, bot.z
            else:
                continue
            self._interrupt_movement_locked(bot)
            bots.steer(bot, *self._approach_direction(bot, tx, tz))
            bot.think_at = now + .1
            return
        super()._dodge_boss_locked(bot, now)

    def _tick_players_locked(self, now, dt):
        boss = self._boss() if self.stage == "boss" else None
        # Companions still crossing the lair may need more than the breath's
        # 4.5 s cast. They can start for cover as soon as Icebolt lands.
        preparing = (boss and boss.type == SAPPHIRON and boss.alerted and not boss.casting
                     and boss.last_special == "boss_nx_icebolt")
        for bot in self.players.values():
            if preparing and bot.is_bot and not bot.dead and not bot.charge and now >= bot.think_at:
                self._seek_shelter(bot, now, boss.x, boss.z, preparing=True)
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
            carry = next((e["abilityId"] for e in self.ground_effects
                          if e.get("_carrier") == player.id and e["abilityId"] in CARRY), None)
            if carry:
                snapshot["raid"] = dict(snapshot["raid"], objective=CARRY[carry])
            elif self.chamber.boss == THADDIUS and (sign := self._sign(player, now)):
                side = "+ POSITIVE · West" if sign > 0 else "− NEGATIVE · East"
                snapshot["raid"] = dict(snapshot["raid"], objective=side + " · Keep 7 m from opposites")
            elif self.chamber.boss == MAEXXNA and tactics.active(player, "nx_wrap", now):
                snapshot["raid"] = dict(snapshot["raid"], objective="Break the Web Wrap to escape")
            elif lock := tactics.active(player, "nx_corrupted", now):
                snapshot["raid"] = dict(snapshot["raid"], objective=f"Heals locked · {lock['endAt'] - now:.0f}s")
            elif (boss := self._boss()) and tactics.active(boss, "nx_berserk", now):
                snapshot["raid"] = dict(snapshot["raid"], objective=f"{boss.name} · Berserk!")
            elif (deadline := self._timers.get("berserk", math.inf)) - now < 20:
                snapshot["raid"] = dict(snapshot["raid"], objective=f"Berserk in {math.ceil(deadline - now)}s")
        if include_static:
            snapshot["raidSpells"] = {key: attack["name"] for key, attack in
                                      (self.guard_attacks | self.boss_attacks).items()} | STATUS
        return snapshot
