"""Cast geometry, successful contacts and interrupted effects share one warning clock."""
import math

from . import tactics
from .naxx_actions import NaxxActions
from .naxx_data import HEIGAN, RIDERS, SAPPHIRON, SPIRITS, npc


LOCKED_STRIKES = ("boss_nx_hateful", "boss_nx_strike", "boss_nx_frostbolt")


class NaxxEffects(NaxxActions):
    def _pursue_locked(self, enemy, target, now, dt, hazards=()):
        if enemy.type == SAPPHIRON and enemy.last_special == "boss_nx_icebolt":
            return
        # A chase across a hall is dangerous. The slow swarm, in contrast,
        # is deliberately kiteable and stays anchored on the moving boss.
        if enemy.boss and enemy.move_speed:
            if any(e.get("abilityId") == "boss_nx_swarm" for e in self.ground_effects):
                dt *= .55
            elif self._distance(enemy, target) > enemy.attack_range + 2:
                dt *= 1.8
        super()._pursue_locked(enemy, target, now, dt, hazards)

    def _tick_boss_special_locked(self, enemy, now):
        if enemy.type == SAPPHIRON and enemy.last_special == "boss_nx_icebolt":
            # Everyone can be hidden behind the new ice. Breath has no target
            # and must still fire when there are no visible players.
            if not enemy.casting and now >= enemy.special_attack_at and (party := self._living()):
                self._start_enemy_cast_locked(enemy, party[0], "boss_nx_breath", now)
                if enemy.casting:
                    enemy.rotation_index += 1
                    enemy.last_special = "boss_nx_breath"
                    enemy.special_attack_at = now + self.boss_attacks["boss_nx_breath"]["cooldown"]
            return
        super()._tick_boss_special_locked(enemy, now)
        if (enemy.type == HEIGAN and enemy.phase == 2 and enemy.casting
                and enemy.casting["abilityId"] == "boss_nx_dance"):
            enemy.special_attack_at = now + 3.8

    def _enemy_auto_attack_locked(self, enemy, target, now, *, ranged_school=None):
        if enemy.type != SAPPHIRON or enemy.last_special != "boss_nx_icebolt":
            super()._enemy_auto_attack_locked(enemy, target, now, ranged_school=ranged_school)

    def _start_enemy_cast_locked(self, enemy, target, ability_id, now):
        if ability_id == "boss_nx_dance":
            # Use a per-game spell entry so animation, cast bar and all
            # eruption lanes share the faster platform timer.
            self.enemy_attacks[ability_id] = dict(self.boss_attacks[ability_id], windup=3 if enemy.phase == 2 else 4)
        if (enemy.type == SAPPHIRON and enemy.last_special == "boss_nx_icebolt"
                and ability_id in ("enemy_swing", "enemy_bolt")):
            return
        if ability_id in ("boss_nx_hateful", "boss_nx_mana", "nx_pounce"):
            visible = self._visible_allies_locked(enemy, now) + [target]
            if ability_id == "boss_nx_hateful":
                melee = [p for p in visible if self._distance(enemy, p) <= enemy.attack_range + 2]
                if not melee:
                    return
                melee.sort(key=lambda p: -enemy.threat.get(p.id, 0))
                backups = [p for p in melee[:3] if p.id != enemy.target_id]
                target = max(backups or melee[:3], key=lambda p: p.hp)
            elif ability_id == "boss_nx_mana":
                casters = [p for p in visible if self.classes[p.class_id]["resourceType"] == "mana"]
                target = max(casters, key=lambda p: p.resource, default=target)
            else:
                target = max(visible, key=lambda p: self._distance(enemy, p))
        super()._start_enemy_cast_locked(enemy, target, ability_id, now)

    def _warn_locked(self, source_id, ability_id, shapes, damage, now):
        index = len(self.ground_effects)
        if ability_id == "nx_flood":
            # Living Poison has a fixed amount in both the halls and the preview.
            damage = self._mechanic_damage(damage)
        super()._warn_locked(source_id, ability_id, shapes, damage, now)
        source = self.enemies.get(source_id)
        if source and source.boss and source.casting:
            target_id = source.casting["targetId"]
            if ability_id in LOCKED_STRIKES or ability_id in ("enemy_swing", "enemy_bolt"):
                # The tank can move a boss without dodging every white hit.
                # A tracked strike cannot splash to a healer standing nearby.
                self.ground_effects[index].update(_carrier=target_id, _targetOnly=True)
        if ability_id in ("boss_nx_swarm", "boss_nx_void", "boss_nx_rain", "boss_nx_blizzard"):
            # Distinct pulse times can hit independently. Adjacent targets within
            # one volley still share the base game's single-hit rule.
            pulses = {}
            for effect in self.ground_effects[index:]:
                effect["_hit"] = pulses.setdefault(effect["impactAt"], set())

    def _resolve_warnings_locked(self, now):
        thaw = False
        for effect in list(self.ground_effects):
            if not effect.get("telegraph"):
                continue
            key = effect["abilityId"]
            source = self.enemies.get(effect["sourceId"])
            if not source or now < source.stun_until:
                continue
            if key in ("boss_nx_swarm", "nx_blast"):
                effect.update(x=source.x, z=source.z)
            if "_carrier" in effect:
                victim = self.players.get(effect["_carrier"])
                if (not victim or victim.dead or not self._is_present_locked(victim)
                        or (key == "nx_plague_burst" and not tactics.active(victim, "boss_nx_plague", now))):
                    self.ground_effects.remove(effect)
                    continue
                effect.update(x=victim.x, z=victim.z)
                if effect.get("_targetOnly"):
                    effect["_hit"].update(p.id for p in self.players.values() if p != victim)
                    effect["_hit"].update(pet.id for p in self.players.values() for pet in p.battle.summons)
            if now < effect["impactAt"] or effect.get("_handled"):
                continue
            effect["_handled"] = True
            if key in ("boss_nx_blink", "nx_nova", "nx_switch"):
                source.threat.clear()
                source.target_id = None
                if key == "nx_switch" and (living := self._living()):
                    source.target_id = max(living, key=lambda p: self._distance(p, source)).id
            elif key == "boss_nx_swarm" and effect["duration"] == self.boss_attacks[key]["windup"]:
                if sum(e.type == npc(16573) for e in self.enemies.values()) < 3:
                    self._summon(source, npc(16573), now)
            elif key in ("boss_nx_meteor", "boss_nx_wrath"):
                effect["_sharing"] = max(1, sum(math.hypot(p.x-effect["x"], p.z-effect["z"]) <= effect["radius"]
                                                for p in self._living()))
            elif key == "boss_nx_injection":
                self._cloud(source, effect["x"], effect["z"], now)
            elif key == "boss_nx_breath":
                thaw = True
            elif key == "nx_decimate":
                for guard in self.enemies.values():
                    if guard.type == npc(16360):
                        guard.hp = min(guard.hp, .05 * guard.max_health)
            elif key == "boss_nx_polarity":
                self._polarity(source, now)
        super()._resolve_warnings_locked(now)
        if thaw:
            self._thaw_ice()

    def _freeze_cover(self, player, dragon, now):
        # The frozen target chooses where the raid gets its next shelter.
        # Keep a free edge behind the ice so the target can move on thaw.
        dx, dz = dragon.x - player.x, dragon.z - player.z
        scale = 2.2 / max(.1, math.hypot(dx, dz))
        if math.hypot(dx, dz) > 4:
            self.map_objects.append(dict(id="nx_frozen_" + player.id, type="ice", variant=1,
                                         x=player.x + dx * scale, z=player.z + dz * scale,
                                         radius=1.6, blocksMovement=True, blocksSight=True))
            self._map_revision += 1
        self._status(player, dragon, "boss_nx_icebolt", 10, now)

    def _thaw_ice(self):
        retained = [o for o in self.map_objects if not o["id"].startswith("nx_frozen_")]
        if len(retained) != len(self.map_objects):
            self.map_objects = retained
            self._map_revision += 1
        for player in self.players.values():
            self._remove(player, "boss_nx_icebolt")

    def _cloud(self, source, x, z, now):
        for step in range(4):
            self._warn_locked(source.id, "nx_cloud", [dict(x=x, z=z, radius=4 + step * .5)],
                              source.damage * .53, now)
            for field in ("impactAt", "expiresAt", "duration"):
                self.ground_effects[-1][field] += step * 1.65

    def _polarity(self, source, now):
        for i, player in enumerate(self._living()):
            for key in ("nx_positive", "nx_negative"):
                self._remove(player, key)
            key = "nx_positive" if (i + self._charge_round) % 2 == 0 else "nx_negative"
            self._status(player, source, key, 40, now, buff=True)
        self._charge_round += 1

    def _wrap(self, player, source, now):
        angle = math.atan2(player.x, player.z)
        self._interrupt_movement_locked(player)
        player.charge = None
        player.x, player.z = 38 * math.sin(angle), 38 * math.cos(angle)
        self._push_out_of_map_objects_locked(player)
        self._clamp_actor_to_arena_locked(player)
        cocoon = self._summon(source, npc(16486), now, pos=(player.x * .96, player.z * .96))
        self._status(player, cocoon, "nx_wrap", 10, now)
        player.target_id = cocoon.id

    def _dot(self, player, source, key, damage, school, interval, duration, now):
        self._remove(player, key)
        player.dots.append(dict(abilityId=key, sourceId=source.id, sourceName=source.name, amount=damage, school=school,
                                nextTick=now + interval, endAt=now + duration, tickInterval=interval))
        self._status(player, source, key, duration, now)

    def _tick_player_dots_locked(self, player, now):
        for dot in player.dots:
            if dot["abilityId"] == "boss_nx_drain" and dot["nextTick"] <= now < dot["endAt"]:
                if source := self.enemies.get(dot["sourceId"]):
                    source.hp = min(source.max_health, source.hp + dot["amount"])
        super()._tick_player_dots_locked(player, now)

    def _effective_armor(self, player, now):
        armor = super()._effective_armor(player, now)
        return armor * .5 if tactics.active(player, "nx_sunder", now) else armor

    def _warning_damage_locked(self, player, effect, source, scale, now):
        key = effect["abilityId"]
        if tactics.protected(player, now) or tactics.active(player, "paladin_divine_shield", now):
            return 0
        if effect.get("_targetOnly"):
            if not source or not source.boss or self.enemies.get(source.id) is not source:
                return 0
            if key == "enemy_bolt" and self._line_of_sight_blocked_locked(source.x, source.z, player.x, player.z):
                return 0
            if key in ("enemy_swing", "enemy_bolt"):
                scale *= 1.2
        if key == "nx_decimate":
            # Decimate sets a health threshold and leaves time for a heal.
            damage = self._mitigate(max(0, player.hp - player.stats["maxHealth"] * .05), self._effective_armor(player, now))
            player.hp -= damage
            return damage
        if key == "boss_nx_polarity":
            return 0
        if key == "nx_charge_arc":
            owner = self.players.get(effect.get("_carrier"))
            if not owner or self._sign(owner, now) * self._sign(player, now) != -1:
                return 0
        if key == "boss_nx_breath" and tactics.active(player, "boss_nx_icebolt", now):
            return 0
        if key in ("boss_nx_breath", "boss_nx_shout") and self._line_of_sight_blocked_locked(
                effect["x"], effect["z"], player.x, player.z):
            return 0
        if key == "boss_nx_plague":
            self._dot(player, source, key, self._mechanic_damage(.55 * player.stats["maxHealth"]), "shadow", 6, 6.5, now)
            self._warn_locked(source.id, "nx_plague_burst",
                              [dict(x=player.x, z=player.z, _carrier=player.id)], source.damage, now)
            self.ground_effects[-1]["_hit"].add(player.id)
            return 0
        if key == "boss_nx_venom" and tactics.active(source, "nx_embrace", now):
            return 0
        if key == "nx_mark_rider":
            rider = source.type if source.type in RIDERS else next((k for k, v in SPIRITS.items()
                                                                      if v == source.type), None)
            if not rider:
                return 0
            mark = "nx_mark_" + rider
            count = 1 + (tactics.active(player, mark, now) or {}).get("stacks", 0)
            self._remove(player, mark)
            self._status(player, source, mark, 17, now, stacks=count)
            mark_damage = min(1., count * count * .045) * player.stats["maxHealth"]
            effect = dict(effect, damage=self._mechanic_damage(mark_damage))
        if key == "boss_nx_meteor":
            scale /= effect.get("_sharing", 1)
        elif key == "boss_nx_wrath":
            scale *= effect.get("_sharing", 1)
        elif key == "boss_nx_mana" and effect.get("_carrier") == player.id:
            player.resource *= .5
            scale *= .22
        if key == "nx_volley" and tactics.active(player, "nx_mark", now):
            scale *= 2
        if source and tactics.active(source, "nx_wall", now):
            scale *= .12
        if source and tactics.active(source, "nx_frenzy", now):
            scale *= 1.8
        if source and tactics.active(source, "nx_berserk", now):
            scale *= 3
        if tactics.active(player, "nx_bite", now):
            scale *= 1.3
        if effect["school"] == "nature" and tactics.active(player, "nx_sludge", now):
            scale *= 1.45
        if effect["school"] == "nature" and (acid := tactics.active(player, "nx_acid", now)):
            scale *= 1 + .2 * acid["stacks"]
        if key in ("nx_static", "boss_nx_shout", "nx_mana_burn"):
            if self.classes[player.class_id]["resourceType"] == "mana":
                player.resource *= .7
            elif key == "nx_mana_burn":
                return 0
        taken = super()._warning_damage_locked(player, effect, source, scale, now)
        if key == "boss_nx_icebolt" and effect.get("_carrier") == player.id and player.hp > 0:
            self._freeze_cover(player, source, now)
        elif taken > 0 and player.hp > 0:
            if key == "nx_grub":
                self._status(player, player, key, 5, now, speed=.5)
            elif source:
                self._on_contact(player, source, key, now, taken)
        return taken

    def _on_contact(self, player, source, key, now, taken):
        if key == "boss_nx_wrap":
            self._wrap(player, source, now)
        elif key == "boss_nx_slime" and self._count(16290) < 13:
            self._summon(source, npc(16290), now, pos=(player.x, player.z))
        elif key == "boss_nx_swarm":
            self._status(player, source, "nx_silenced", 2, now)
            if player.casting:
                self._interrupt_movement_locked(player)
        elif key in ("boss_nx_chains", "nx_scream", "nx_fear", "nx_dive", "boss_nx_spray"):
            self._status(player, source, key, 1.7 if key != "boss_nx_chains" else 3, now)
        elif key == "boss_nx_blast":
            self._dot(player, source, key, self._mechanic_damage(player.stats["maxHealth"] * .18), "frost", 1, 4.5, now)
        elif key in ("nx_mark", "nx_mortal", "nx_curse", "nx_bite", "nx_sludge", "nx_sunder",
                     "boss_nx_harvest", "boss_nx_necrotic"):
            self._status(player, source, key, 10, now)
        elif key in ("boss_nx_wound", "nx_acid"):
            count = min(4, 1 + (tactics.active(player, key, now) or {}).get("stacks", 0))
            self._status(player, source, key, 13, now, stacks=count)
        elif key in ("nx_poison", "nx_decay", "nx_acid_rain", "nx_pounce", "nx_bile",
                     "boss_nx_venom", "boss_nx_fire", "boss_nx_drain"):
            school = self.enemy_attacks[key]["school"]
            self._dot(player, source, key, source.damage * .23, school, 2, 8.5, now)
        elif key in ("nx_web", "nx_toss"):
            self._interrupt_movement_locked(player)
            player.x, player.z = (source.x + player.x) / 2, (source.z + player.z) / 2
            self._push_out_of_map_objects_locked(player)
            if key == "nx_web":
                self._dot(player, source, key, source.damage * .18, "nature", 2, 6.5, now)
        elif key in ("nx_stomp", "nx_flay", "boss_nx_blizzard"):
            self._status(player, source, key, 4, now, speed=.55)
        elif key in ("nx_charge", "nx_freeze"):
            self._status(player, source, key, 2.5, now)
        elif key == "nx_drain":
            source.hp = min(source.max_health, source.hp + taken)
        elif key == "nx_whirl" and source.type == npc(16194):
            self._status(player, source, "nx_mortal", 8, now)
