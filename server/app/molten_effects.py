"""Interruptible spells, timed curses and the contextual raid action."""
from __future__ import annotations

import time

from . import tactics
from .encounters import in_danger
from .molten_guards import ANNIHILATOR, ELEMENTAL, FIRESWORN, GUARD_DISPELS, REAVER, SURGER
from .raid_data import GOLEMAGG, MAGMADAR, SHAZZRAH

DISPELS = GUARD_DISPELS | {"boss_doom", "boss_lucifron_curse", "boss_gehennas_curse",
                          "boss_shazzrah_curse", "boss_ignite_mana", "boss_magma_shackles"}
DISPEL_PRIORITY = {"boss_doom": 0, "mc_dominate_mind": 1}
BANISHABLE = {ANNIHILATOR, ELEMENTAL, FIRESWORN, REAVER, SURGER}
CONTROL = ("mc_dominate_mind", "boss_panic", "mc_stomp", "mc_fist", "mc_lava_blast")
COUNTERS = {"dispel": "Dispel", "banish": "Banish", "tranquilize": "Tranquilizing Shot", "purge": "Purge"}


class MoltenEffects:
    def _control_hero_locked(self, player, source, ability_id, duration, now):
        self._interrupt_movement_locked(player)
        player.charge = None
        self._upsert_active_effect_locked(player, source.id, ability_id, "debuff", duration, now)
        self._emit_locked(dict(type="status", sourceId=source.id, targetId=player.id, abilityId=ability_id,
                               status="controlled", duration=duration))

    def _control_movement_locked(self, player, now, dt):
        for key in CONTROL:
            effect = tactics.active(player, key, now)
            if not effect:
                continue
            source = self.enemies.get(effect["sourceId"])
            if source and key in ("mc_dominate_mind", "boss_panic"):
                direction = 1 if key == "mc_dominate_mind" else -1
                step = direction * min(1., dt * 3 / max(.1, self._distance(source, player)))
                player.x += step * (source.x - player.x)
                player.z += step * (source.z - player.z)
                self._push_out_of_map_objects_locked(player)
                self._clamp_actor_to_arena_locked(player)
            return True
        return False

    def _cast_ability_locked(self, player, slot, ground_position=None):
        if not any(tactics.active(player, key, time.monotonic()) for key in CONTROL):
            super()._cast_ability_locked(player, slot, ground_position)

    def _ability_cost_locked(self, player, ability):
        cost = super()._ability_cost_locked(player, ability)
        return 2 * cost if tactics.active(player, "boss_lucifron_curse", time.monotonic()) else cost

    def _player_dict(self, player, now):
        state = super()._player_dict(player, now)
        state["feared"] = bool(tactics.active(player, "boss_panic", now))
        if tactics.active(player, "boss_lucifron_curse", now):
            state["stats"] = dict(state["stats"], resourceCostMultiplier=2 * player.stats["resourceCostMultiplier"])
        return state

    def _heal_amount_locked(self, player, amount):
        if tactics.active(player, "boss_gehennas_curse", time.monotonic()):
            amount *= .25
        return super()._heal_amount_locked(player, amount)

    def _start_enemy_cast_locked(self, enemy, target, ability_id, now):
        if not enemy.boss:
            target = self._guard_target_locked(enemy, target, ability_id, now)
        elif ability_id == "boss_lava_bomb":
            # Breath threatens the front. Aim the double impact at the
            # closest visible ally instead of stacking both on the tank.
            others = (p for p in self._visible_allies_locked(enemy, now) if self._distance(p, enemy) <= 30)
            target = min(others, key=lambda p: self._distance(p, enemy), default=target)
        super()._start_enemy_cast_locked(enemy, target, ability_id, now)
        if ability_id == "boss_teleport" and enemy.casting:
            victim = self.players.get(enemy.casting["targetId"])
            if victim and not self._is_ice_blocked_locked(victim, now) and not tactics.active(victim, "paladin_divine_shield", now):
                self._interrupt_movement_locked(victim)
                victim.charge = None
                victim.x, victim.z = self.fire_pit

    def _resolve_warnings_locked(self, now):
        # Caster effects resolve even if every player dodges the pulse. Interrupts
        # remove the warning entirely, including the accompanying buff or teleport.
        for warning in self.ground_effects:
            if not warning.get("telegraph") or now < warning["impactAt"]:
                continue
            boss = self.enemies.get(warning["sourceId"])
            if not boss or not boss.boss or boss.stun_until > now:
                continue
            key = warning["abilityId"]
            if key == "boss_blink" and not tactics.frozen(boss, now):
                boss.threat.clear()
                boss.target_id = None
            elif key == "boss_magma_splash":
                # Leaving the blast cools the armor melted by Golemagg's
                # melee hits. Standing inside with a shield does not.
                for hero in self.players.values():
                    if not in_danger(warning, hero.x, hero.z):
                        hero.active_effects[:] = [e for e in hero.active_effects if e["abilityId"] != key]
            elif key == "boss_shazzrah_curse":
                self._upsert_active_effect_locked(boss, boss.id, "mc_dampen", "buff", 8, now)
            elif key == "boss_reflection":
                for guard in self.enemies.values():
                    self._upsert_active_effect_locked(guard, boss.id, "mc_reflection", "buff", 4, now)
        super()._resolve_warnings_locked(now)

    def _dot_locked(self, player, source, key, amount, school, interval, duration, now, *, heavy=False):
        player.dots[:] = [d for d in player.dots if d["abilityId"] != key]
        player.dots.append(dict(abilityId=key, sourceId=source.id, sourceName=source.name,
                                amount=amount, school=school, heavy=heavy,
                                nextTick=now + interval, endAt=now + duration, tickInterval=interval))
        self._upsert_active_effect_locked(player, source.id, key, "debuff", duration, now)

    def _reflect_locked(self, player, guard, raw, now):
        # A reflected area spell has a single return hit, not one per elite.
        if not tactics.active(player, "mc_reflected", now):
            reflected = self._mechanic_damage(min(raw * .4, player.stats["maxHealth"] * .18))
            self._dot_locked(player, guard, "mc_reflected", reflected,
                             "arcane", .55, 1, now)

    def _tick_player_dots_locked(self, player, now):
        for dot in player.dots:
            if dot["abilityId"] == "boss_ignite_mana" and dot["nextTick"] <= now < dot["endAt"]:
                player.resource = max(0, player.resource - player.stats["maxResource"] * .07)
        super()._tick_player_dots_locked(player, now)

    def _splash_locked(self, player, boss, now):
        key = "boss_magma_splash"
        stacks = (tactics.active(player, key, now) or {}).get("stacks", 0)
        self._upsert_active_effect_locked(player, boss.id, key, "debuff", 8, now)
        player.active_effects[-1]["stacks"] = min(5, stacks + 1)

    def _effective_armor(self, player, now):
        # A cleanse or expiry also affects pending burns, without mutating
        # the character's permanent equipment, attribute or form bonuses.
        armor = super()._effective_armor(player, now)
        if tactics.active(player, "mc_melt_armor", now):
            armor *= .5
        if debuff := tactics.active(player, "boss_magma_splash", now):
            armor *= 1 - .18 * debuff["stacks"]
        return armor

    def _warning_damage_locked(self, player, effect, source, scale, now):
        key = effect["abilityId"]
        if tactics.protected(player, now) or tactics.active(player, "paladin_divine_shield", now):
            return 0
        if key in ("boss_lucifron_curse", "boss_gehennas_curse", "boss_shazzrah_curse"):
            self._upsert_active_effect_locked(player, source.id, key, "debuff", 10, now)
            return 0
        if key == "boss_doom":
            self._dot_locked(player, source, key, self._mechanic_damage(self.boss_attacks[key]["minDamage"]), "shadow", 5, 5.5, now,
                             heavy=True)
            return 0
        if key == "boss_ignite_mana":
            if self.classes[player.class_id]["resourceType"] == "mana":
                self._dot_locked(player, source, key, source.damage * .36, "fire", 2, 8.5, now)
            return 0
        if key == "boss_antimagic":
            player.shield = player.shield_until = 0
            player.active_effects[:] = [e for e in player.active_effects if e["abilityId"] != tactics.FROST_SHIELD]
        if effect["school"] == "fire" and tactics.active(player, "mc_fire_vulnerability", now):
            scale *= 1.5
        if effect["school"] != "physical" and tactics.active(player, "boss_shazzrah_curse", now):
            scale *= 2
        taken = super()._warning_damage_locked(player, effect, source, scale, now)
        if taken <= 0 or player.hp <= 0 or not source:
            return taken
        self._guard_hit_locked(player, effect, source, now)
        if key == "boss_panic":
            self._control_hero_locked(player, source, key, 1.8, now)
        elif key == "boss_magma_shackles":
            self._upsert_active_effect_locked(player, source.id, key, "debuff", 5, now)
            player.active_effects[-1]["speedFactor"] = .55
        elif key == "boss_demoralizing_shout":
            self._upsert_active_effect_locked(player, source.id, key, "debuff", 7, now)
        elif key == "boss_pyroblast":
            self._dot_locked(player, source, "mc_pyro_burn", source.damage * .32, "fire", 1.5, 5, now)
        elif source.type == GOLEMAGG and key in ("enemy_swing", "boss_magma_splash"):
            self._splash_locked(player, source, now)
        elif key == "boss_wrath":
            source.threat.pop(player.id, None)
            if source.target_id == player.id:
                source.target_id = None
        return taken

    def _counter(self, player, now):
        """Return the single most urgent action. A client cannot supply an arbitrary target."""
        if (self.match_state != "running" or self.stage not in ("trash", "boss") or player.dead
                or not self._is_present_locked(player) or not player.class_id):
            return None

        def reachable(actor):
            return (self._target_distance(player, actor) <= 22 and
                    not self._line_of_sight_blocked_locked(player.x, player.z, actor.x, actor.z))

        ally = self.players.get(player.ally_target_id)
        for friend in (ally, player, *self.players.values()):
            if (not friend or friend.dead or not self._is_present_locked(friend)
                    or not friend.active_effects or not reachable(friend)):
                continue
            debuff = min((e for e in friend.active_effects if e["abilityId"] in DISPELS
                          and e["endAt"] > now),
                         key=lambda e: DISPEL_PRIORITY.get(e["abilityId"], 2), default=None)
            if debuff:
                return "dispel", friend, debuff["abilityId"]
        boss = self._boss()
        if boss and boss.type == MAGMADAR and player.class_id == "hunter" and reachable(boss):
            if any(e["abilityId"] == "mc_frenzy" for e in boss.active_effects):
                return "tranquilize", boss, "mc_frenzy"
        if boss and boss.type == SHAZZRAH and tactics.active(boss, "mc_dampen", now) and reachable(boss):
            return "purge", boss, "mc_dampen"
        enemy = self.enemies.get(player.target_id)
        if (enemy and player.class_id == "warlock" and enemy.type in BANISHABLE and reachable(enemy)
                and not tactics.active(enemy, "mc_banish", now)):
            return "banish", enemy, "mc_banish"
        return None

    def _use_counter_locked(self, player, now, action):
        kind, target, key = action
        if now < player.cooldowns.get("mc_counter", 0):
            return
        if kind == "banish":
            self._stun_enemy_locked(player, target, key, 8, now)
        else:
            target.active_effects[:] = [e for e in target.active_effects if e["abilityId"] != key]
            target.dots[:] = [d for d in target.dots if d["abilityId"] != key]
            if kind == "tranquilize":
                target.attack_interval /= .58
                target.move_speed /= 1.35
        player.cooldowns["mc_counter"] = now + (12 if kind == "banish" else 5)
        self._emit_locked(dict(type="status", sourceId=player.id, targetId=target.id,
                               abilityId="mc_" + kind, status=kind))

    def _tick_players_locked(self, now, dt):
        for bot in self.players.values():
            if not bot.is_bot or now < bot.cooldowns.get("mc_counter", 0):
                continue
            action = self._counter(bot, now)
            if action and action[0] == "banish" and len(self.enemies) < 2:
                continue
            if action and (action[0] != "dispel" or bot.bot_role == "healer"):
                self._use_counter_locked(bot, now, action)
        super()._tick_players_locked(now, dt)

    def _personalize_locked(self, snapshot, player_id, include_static):
        snapshot = super()._personalize_locked(snapshot, player_id, include_static)
        player = self.players.get(player_id)
        now = time.monotonic()
        if player and (action := self._counter(player, now)):
            kind, target, key = action
            snapshot["raid"] = dict(snapshot["raid"], counter=dict(
                kind=kind, label=COUNTERS[kind], target=target.id, name=target.name, effect=key,
                remaining=round(max(0., player.cooldowns.get("mc_counter", 0) - now), 1)))
        if include_static:
            snapshot["raidSpells"] = {key: attack["name"] for key, attack in self.guard_attacks.items()}
        return snapshot

    async def handle_message(self, player_id, msg):
        if msg.get("type") != "raid_counter":
            return await super().handle_message(player_id, msg)
        async with self._lock:
            player = self.players.get(player_id)
            now = time.monotonic()
            if player and not player.is_bot and (action := self._counter(player, now)):
                if (action[0], action[1].id, action[2]) == (msg.get("kind"), msg.get("target"), msg.get("effect")):
                    self._use_counter_locked(player, now, action)
