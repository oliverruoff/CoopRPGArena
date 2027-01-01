"""Molten Core, a cooperative ten-chamber expedition using the PvE combat loop."""
from __future__ import annotations

import math
import time
from typing import Any

from . import bots, combat_stats, tactics
from .encounters import in_danger, raid_multipliers
from .builds import BUILD_ACTIONS, BUILD_POINTS, MAX_PVP_SPELLS, PVP_ATTRIBUTES, BuildRules
from .game import Enemy, Game, Player, load_json
from .legacy import ProfileStore
from .raid_attacks import BOSS_ATTACKS, pattern
from .raid_data import CHAMBERS, Chamber
from .molten_guards import GUARDS, GUARD_ATTACKS, GUARD_HINTS, HEALER, MoltenGuards
from .molten_encounters import MoltenEncounters
from .raid_seals import SealRitual


GATE_Z = 22
GATE_RADIUS = 2.4
ENTRY_Z = -20
GUARD_DAMAGE = 1.30
BOSS_BASIC_DAMAGE = 1.40
BOSS_SPECIAL_DAMAGE = 1.55
BOSS_SPECIAL_MIN_DAMAGE = 210


class RaidExpedition(BuildRules, Game):
    """Party, checkpoints, guide, warnings and rewards shared with Hollow Spire."""
    # Share profiles, but keep wave talents, relics and journal progress out of raids.
    mastery_enabled = False
    armor_reward = None
    wave_telegraphs = False
    # Two distinct missed warnings can kill. Keep simultaneous overlaps
    # survivable, and keep normal weapon attacks on the regular PvE limits.
    heavy_hit_limit = .84
    heavy_burst_limit = .86
    boss_auto_multiplier = 1.4
    manual_pulls = True
    heal_between_rooms = True
    ritual_type = SealRitual
    guarded_bosses = ()
    push_attacks = ()
    quake_guard = None
    marks = ()
    multi_target = ()
    linked_pull = False
    passive_guards = ()
    recurring_adds = ()
    extra_guards = True
    boss_z = 14

    def __init__(self, store: ProfileStore | None = None) -> None:
        super().__init__(store)
        # Fixed raid stats are visible in the lobby. Keep PvE damage and healing
        # while offering the same spell pool and hotkeys as saved arena builds.
        self.constants["maxLevel"] = 1
        self.upgrades = []
        for spell in load_json("pvp_balance.json")["excludedAbilities"]:
            self.abilities.pop(spell, None)
        tuning = self.constants["raidScaling"]
        for key, hero in self.classes.items():
            for stat, growth in hero["statGrowth"].items():
                hero["baseStats"][stat] += growth * tuning["baseGrowth"]
            # Display these values in the lobby and scale investment from them.
            hero["baseStats"].update(tuning["defenses"][key])
        combat_stats.fixed_build_stats(self.classes, self.abilities, self.constants["fixedBuildPowerShare"],
                                       tuning["baseGrowth"])
        self.bosses = {room.boss: room.boss_stats() for room in self.rooms}
        self.enemies_data = self.guards.copy()
        self.enemy_attacks.update(self.guard_attacks)
        self.enemy_attacks.update(self.boss_attacks)
        self.constants["pveHealthPerAlly"] = {"boss": .86, "regular": .28}
        self.constants["enemyVision"]["range"] = self.constants["raidVisionRange"]
        self._guide = [
            dict(id=room.boss, boss=room.boss_name, name=room.name, hint=room.hint, phaseHint=room.phase_hint,
                 seal=self.ritual_type.names.get(number),
                 guards=[dict(id=unit, name=self.guards[unit]["name"], hint=self.guard_hints[unit])
                         for unit in dict.fromkeys(unit for pack in room.packs for unit in pack)],
                 attacks=[dict(id=key, name=self.boss_attacks[key]["name"], hint=self.boss_attacks[key]["hint"],
                               windup=self.boss_attacks[key]["windup"],
                               lethal=self.boss_attacks[key].get("lethal", False))
                          for key in room.rotation])
            for number, room in enumerate(self.rooms, 1)
        ]
        self.ritual = self.ritual_type()
        self.stage = "trash"
        self.pack = 1
        self._in_gate: set[str] = set()
        self._phase = 1
        self._tank_pull: str | None = None

    def _preview_stats_locked(self, player: Player) -> None:
        super()._preview_stats_locked(player)
        player.base_stats = combat_stats.equipped_stats(player, self.classes[player.class_id]) if player.class_id else {}

    def _profile_changed_locked(self, player: Player, action: str) -> None:
        if action == "logout_profile":
            self._edit_build_locked(player, {"type": "reset_build"})

    def _valid_build_locked(self, player: Player) -> bool:
        return super()._valid_build_locked(player) and len(player.abilities) == MAX_PVP_SPELLS

    def _equip_bot_locked(self, bot: Player, hero: str) -> None:
        combat_stats.equip(bot, hero, bot.bot_role)
        bot.name = f"Bot · {self.classes[hero]['name']}"[:18]
        bot.ability_slots.clear()
        self._equip_kit_locked(bot)
        self._preview_stats_locked(bot)
        bot.think_at = 0
        bot.ready = True

    def _equip_kit_locked(self, player: Player) -> None:
        super()._equip_kit_locked(player)
        if player.class_id == "warrior" and player.combat_role == "tank":
            player.build[player.build.index("spell:warrior_intervene")] = "spell:warrior_taunting_blow"
            self._sync_loadout_locked(player)

    def _start_match_locked(self) -> None:
        if any(self._is_present_locked(p) and not self._valid_build_locked(p) for p in self.players.values()):
            self.countdown_until = None
            return
        super()._start_match_locked()

    def _starting_loadout_locked(self, player: Player) -> None:
        self._sync_loadout_locked(player)
        self._preview_stats_locked(player)

    def _player_dict(self, player, now):
        result = super()._player_dict(player, now)
        result["build"] = player.build
        if self.match_state == "lobby" and player.class_id in combat_stats.TANK_STANCES:
            result["tankStanceLearned"] = combat_stats.TANK_STANCES[player.class_id] in player.abilities
        return result

    @property
    def chamber(self) -> Chamber:
        return self.rooms[max(1, self.wave["number"]) - 1]

    def _encounter_multipliers(self, number, allies):
        health, damage = raid_multipliers(number)
        tuning = self.constants["raidScaling"]
        growth = tuning["roomGrowth"]
        solo = 0 if allies else min(1, (number - 1) / tuning["soloRamp"])
        return ((1 + (health - 1) * growth) * (1 - solo * tuning["soloHealthReduction"]),
                (1 + (damage - 1) * growth) * (1 - solo * tuning["soloDamageReduction"]))

    def spawn_enemy_locked(self, typ, position=None, *, slot=None) -> Enemy:
        enemy = super().spawn_enemy_locked(typ, position, slot=slot)
        return self._scale_raid_enemy(enemy)

    def _scale_raid_enemy(self, enemy):
        tuning = self.constants["raidScaling"]
        if enemy.boss:
            stats = tuning["boss"]
        elif enemy.type in self.recurring_adds:
            stats = tuning["recurring"]
        else:
            stats = tuning["regular"]
        enemy.hp = enemy.max_health = round(enemy.max_health * stats["health"], 1)
        enemy.damage *= tuning["damage"]
        enemy.xp = 0
        return enemy

    def _mechanic_damage(self, raw: float) -> float:
        """Only for fixed or health-based hits. Enemy.damage is already tuned at spawn."""
        return raw * self.constants["raidScaling"]["mechanicDamage"]

    def _generate_map_locked(self) -> None:
        self._map_revision += 1
        self.map_objects = [
            dict(id=f"{self.chamber.boss}_{index}", type=kind, x=x, z=z, radius=radius,
                 blocksMovement=True, blocksSight=True, variant=index % 3)
            for index, (kind, x, z, radius) in enumerate(self.chamber.cover)
        ]

    def _restart_to_lobby_locked(self, keep_connected_spectators: bool = True) -> None:
        super()._restart_to_lobby_locked(keep_connected_spectators)
        self._tank_pull = None
        self.map_objects = []
        self._map_revision += 1
        self.stage, self.pack = "trash", 1
        self.ritual = self.ritual_type()

    def _resume_party_locked(self, pause: float) -> None:
        # The last human left while the room was running. Keep the remaining
        # windup, including staggered strikes and partially travelled waves.
        for warning in self.ground_effects:
            if warning.get("telegraph"):
                warning["impactAt"] += pause
                warning["expiresAt"] += pause
        for enemy in self.enemies.values():
            enemy.attack_at += pause
            if enemy.auto_attack_at is not None:
                enemy.auto_attack_at += pause
            enemy.special_attack_at += pause
            if enemy.casting:
                enemy.casting["startAt"] += pause
                enemy.casting["endAt"] += pause
        if self.ritual.channeler:
            self.ritual.started += pause

    def _start_wave_locked(self, number: int) -> None:
        self._enter_locked(number)

    def _enter_locked(self, number: int, *, retry: bool = False) -> None:
        first = self.wave["number"] == 0
        self.ritual = self.ritual_type(number)
        self.wave = dict(number=number, name=self.rooms[number - 1].name, zone=self.zone,
                         state="active", boss=False, aliveEnemies=0, nextWaveAt=None)
        if not first:
            self._generate_map_locked()
        self.match_state = "running"
        self.match_stats = {}
        self._boss_slain = False
        self._phase = 1
        self._in_gate.clear()
        self.ground_effects.clear()
        self.enemies.clear()
        now = time.monotonic()
        # Keep disconnected heroes at the same checkpoint for a later rejoin.
        party = [p for p in self.players.values() if p.was_active and p.class_id and not p.spectator]
        party.sort(key=lambda p: p.is_bot)
        for i, player in enumerate(party):
            slot = i % 7
            player.x = ((slot + 1) // 2) * (1 if slot % 2 else -1) * 1.65
            player.z = ENTRY_Z - (i // 7 % 3) * 1.45
            player.facing = 0
            self._restore_locked(player, now, refill=first or retry or self.heal_between_rooms)
            player.wave_damage = 0
        self._spawn_pack_locked(1, now)

    def _restore_locked(self, player: Player, now: float, *, refill: bool) -> None:
        """Reset combat, retaining the build and assigned keys."""
        self._tick_stat_buffs_locked(player, math.inf)
        self._clear_shapeshift_locked(player)
        player.shield = player.shield_until = player.stealth_until = player.jump_until = 0
        player.jump = player.look = None
        player.auto_attack_haste_until = 0
        player.auto_attack_haste_multiplier = 1
        player.global_cooldown_until = player.think_at = 0
        player.cooldowns.clear()
        player.recent_hits.clear()
        player.death_recap.clear()
        player.dots.clear()
        player.hots.clear()
        player.auras.clear()
        player.active_effects.clear()
        # Permanent companions cross the gate. Short-lived units and portals
        # cannot retain references to targets or coordinates in the last room.
        pets = [s for s in player.battle.summons if s.kind in ("wolf", "succubus") and s.hp > 0]
        player.battle = tactics.Battle(summons=pets, serial=player.battle.serial)
        for pet in pets:
            pet.x, pet.z = player.x, player.z
            pet.target_id = None
            if refill:
                pet.hp = pet.max_health
        if demon := player.bond.demon:
            demon.x, demon.z = player.x, player.z
        player.input = {}
        player.direction = player.on_rock = player.charge = player.casting = None
        player.target_id = player.ally_target_id = None
        player.suppress_auto_target = False
        if refill:
            player.hp = player.stats["maxHealth"]
        elif player.dead:
            # A disconnected casualty can miss the boss-clear resurrection.
            player.hp = .45 * player.stats["maxHealth"]
        else:
            player.hp = min(player.hp, player.stats["maxHealth"])
        player.dead = False
        player.resource = (self.constants["pveOpeningRage"] if player.class_id == "warrior"
                           else player.stats["maxResource"])
        player.auto_attack_at = now + player.stats["autoAttackInterval"]

    def _spawn_pack_locked(self, pack: int, now: float) -> None:
        self._tank_pull = None
        self.stage, self.pack = "trash", pack
        room = self.chamber
        roster = list(room.packs[pack - 1])
        size = sum(self._is_present_locked(p) for p in self.players.values())
        extras = [unit for unit in roster if unit != self.healer]
        for i in range(min(3, size // 2) if self.extra_guards else 0):
            roster.append(extras[i % len(extras)])
        # Pulls progress from the entry aisle to the far dais. A staggered front
        # leaves firing lanes through the columns and keeps healers in the rear.
        center = -7 + 14 * (pack - 1) / max(1, len(room.packs) - 1)
        for i, unit in enumerate(roster):
            x = (i - (len(roster) - 1) * .5) * 2.6
            z = center + (2 if unit == self.healer else (i % 2) * 1.2)
            self._spawn_locked(unit, x, z, now)
        self.wave.update(boss=False, hint=self._pack_hint())

    def _spawn_locked(self, unit: str, x: float, z: float, now: float) -> Enemy:
        enemy = self.spawn_enemy_locked(unit, dict(x=x, z=z))
        enemy.facing = math.atan2(-enemy.x, ENTRY_Z - enemy.z)
        enemy.attack_at = now + 1.4
        enemy.special_attack_at = now + (1.3 if enemy.boss else 2.5)
        # Unengaged packs guard their post. They never patrol back to the entrance.
        enemy.patrol_at = math.inf
        return enemy

    def _spawn_boss_locked(self, now: float) -> Enemy:
        self._tank_pull = None
        self.stage = "boss"
        self.pack = len(self.chamber.packs)
        self.wave.update(boss=True, hint=self.chamber.hint)
        return self._spawn_locked(self.chamber.boss, 0, self.boss_z, now)

    def _reinforcement_position_locked(self, boss: Enemy, angle: float) -> tuple[float, float]:
        # A boss can be pulled right up to a pillar or the outer rim. Search in
        # both directions, reserving room for each guard as it arrives.
        for radius in (max(4.5, boss.hit_radius + 1.7), 6, 8):
            for step in range(24):
                turn = ((step + 1) // 2) * (-1 if step % 2 else 1)
                a = angle + turn * math.tau / 24
                x, z = boss.x + math.sin(a) * radius, boss.z + math.cos(a) * radius
                if math.hypot(x, z) > self.constants["arenaRadius"] - 1.5:
                    continue
                if any(math.hypot(x - o["x"], z - o["z"]) < o["radius"] + .8 for o in self.map_objects):
                    continue
                if any(math.hypot(x - e.x, z - e.z) < 2.5 for e in self.enemies.values()):
                    continue
                if not self._line_of_sight_blocked_locked(boss.x, boss.z, x, z):
                    return x, z
        return self._spawn_position_locked(len(self.enemies))

    def _protection_sources(self, boss: Enemy) -> list[tuple[float, float]]:
        return []

    def _damage_enemy_locked(self, player: Player, enemy: Enemy, raw: float, school: str,
                             threat_multiplier: float, ability_id: str | None = None) -> None:
        # Plague ticks already derive from the mitigated swing. Apply positional
        # bonuses once, before the usual armor, critical strike and threat rules.
        if enemy.boss and ability_id != "deathknight_plague_presence":
            if enemy.type == "spire_snail" and enemy.phase == 2:
                dx, dz = player.x - enemy.x, player.z - enemy.z
                forward = dx * math.sin(enemy.facing) + dz * math.cos(enemy.facing)
                if forward < -.5 * math.hypot(dx, dz):  # rear 120-degree arc
                    raw *= 1.3
            elif enemy.type in self.guarded_bosses and self._protection_sources(enemy):
                raw *= .5
        super()._damage_enemy_locked(player, enemy, raw, school, threat_multiplier, ability_id)

    def _dismiss_guards(self, boss: Enemy) -> bool:
        return True

    def _kill_enemy_locked(self, enemy_id: str, killer_id: str | None = None) -> None:
        boss = self.enemies.get(enemy_id)
        if boss and boss.boss and self._dismiss_guards(boss):
            # Summoned attendants vanish with their boss and grant no additional kills.
            for eid in list(self.enemies):
                if eid != enemy_id:
                    self._remove_warnings_locked(eid)
                    del self.enemies[eid]
            for player in self.players.values():
                if player.target_id not in self.enemies:
                    player.target_id = None
        super()._kill_enemy_locked(enemy_id, killer_id)

    def _clear_wave_locked(self, now: float) -> None:
        if self.stage not in ("trash", "boss"):
            return
        self._remove_warnings_locked("arena")
        for p in self.players.values():
            if not self._is_present_locked(p):
                continue
            self._clear_player_dots_locked(p)
            if p.dead:
                p.dead = False
                p.death_recap.clear()
                p.hp = .45 * p.stats["maxHealth"]
            maximum = p.stats["maxHealth"]
            if self.stage == "trash" or self.heal_between_rooms:
                p.hp = min(maximum, p.hp + maximum * (.35 if self.stage == "trash" else 1))
            p.resource = min(p.stats["maxResource"], p.resource + .4 * p.stats["maxResource"])
        if self.stage == "trash":
            if self.pack < len(self.chamber.packs):
                self._spawn_pack_locked(self.pack + 1, now)
            else:
                self._spawn_boss_locked(now)
            return
        self._award_wave_locked()
        if self.wave["number"] == len(self.rooms):
            self.stage = "victory"
            self.match_state = "victory"
            if self.armor_reward:
                self._award_armor_locked(self.armor_reward)
            self.wave["state"] = "complete"
            self.match_stats = self._compute_match_stats_locked()
        else:
            self.stage = "gate"
            # Someone already on the threshold must leave and re-enter or press Advance.
            self._in_gate = self._gate_heroes_locked()

    def _gate_heroes_locked(self) -> set[str]:
        return {p.id for p in self.players.values() if self._is_present_locked(p) and not p.dead
                and not p.is_bot and math.hypot(p.x, p.z - GATE_Z) <= GATE_RADIUS}

    def _dodge_boss_locked(self, bot: Player, now: float) -> None:
        if bot.dead or bot.charge or now < bot.think_at:
            return
        # For rings and moving waves the ordinary last-second dodge starts too late.
        zones = []
        for e in self.ground_effects:
            if not e.get("telegraph") or e["abilityId"] not in self.boss_attacks or bot.id in e["_hit"]:
                continue
            if e.get("lethal") and e["impactAt"] - now < 2.5:
                zones.append(e)
                continue
            if e["impactAt"] - now < 1.6 and (e.get("travel") or e["innerRadius"] or e["type"] == "enemy_charge"):
                zones.append(e)
        if not zones:
            return
        # Leave a stride of clearance so the next approach does not step straight
        # back inside before impact. Only the bot's route uses this margin.
        padded = tuple(dict(e, radius=e["radius"] + .85, innerRadius=max(0, e["innerRadius"] - .85))
                       for e in zones)
        if any(in_danger(e, bot.x, bot.z) for e in padded):
            # Between overlapping rings, a short step looks worse in every
            # direction. Look far enough ahead to find one of the safe eyes.
            probe = .45
            if len(zones) > 1:
                probe = max(probe, min(e["innerRadius"] for e in zones))
            self._interrupt_movement_locked(bot)
            bots.steer(bot, *self._evade_arena_locked(bot, 0, 0, probe, padded))
            bot.think_at = now + .1

    def _has_tank_locked(self) -> bool:
        return any(p.is_bot and p.bot_role == "tank" and not p.dead and p.hp > 0 and self._is_present_locked(p)
                   for p in self.players.values())

    def _pull_target_locked(self, player: Player) -> Enemy | None:
        if (self.match_state != "running" or self.wave["state"] != "active" or self.stage not in ("trash", "boss")
                or player.is_bot or not player.class_id or player.dead or player.hp <= 0 or not self._is_present_locked(player)
                or not self._has_tank_locked() or any(e.alerted for e in self.enemies.values())):
            return None
        # A committed pull is shared by the party. Before that, each human
        # may inspect a different target without releasing the companions.
        if self._tank_pull:
            return self.enemies.get(self._tank_pull)
        now = time.monotonic()
        targets = (e for e in self.enemies.values()
                   if e.hp > 0 and e.type not in self.passive_guards and not tactics.protected(e, now))
        return min(targets, key=lambda e: (e.id != player.target_id, not e.boss, self._target_distance(player, e)),
                   default=None)

    def _enemy_can_see_locked(self, enemy: Enemy, player: Player, now: float | None = None) -> bool:
        # A follower left at the old pack's position must not wake the next
        # one while returning to formation. Humans can always pull by proximity.
        if (player.is_bot and not (self._tank_pull and player.bot_role == "tank")
                and self._has_tank_locked() and not any(e.alerted for e in self.enemies.values())):
            return False
        return super()._enemy_can_see_locked(enemy, player, now)

    def _regroup_locked(self, leaders: list[Player], now: float, pull: Enemy | None = None) -> None:
        """Spread out behind each human before a pull, facing the nearest pack."""
        ranks: dict[tuple[str, float], int] = {}
        for bot in self.players.values():
            if not bot.is_bot or bot.dead or bot.casting or bot.charge or not self._is_present_locked(bot):
                continue
            bots.upgrade(self, bot)
            bot.think_at = now + .1
            bots.steer(bot, 0, 0)
            if self.stage == "gate" or not self.enemies:
                bot.target_id = None
                continue
            if bot.bot_role == "tank" and not combat_stats.is_tank(bot):
                stance = combat_stats.TANK_STANCES.get(bot.class_id)
                if stance in bot.ability_slots and now >= bot.global_cooldown_until:
                    self._cast_ability_locked(bot, bot.ability_slots[stance])
            if pull and bot.bot_role == "tank":
                # Acquire the ordered target and start moving before throwing
                # the shield. Keep closing for melee if the pull is blocked.
                key = "paladin_avengers_shield"
                if (bot.target_id == pull.id and key in bot.ability_slots
                        and now >= max(bot.global_cooldown_until, bot.cooldowns.get(key, 0))):
                    ability = self.abilities[key]
                    if (bot.resource >= tactics.ability_cost(bot, ability) and self._target_distance(bot, pull) <= ability["range"]
                            and tactics.can_see(self, bot, pull, False)):
                        self._cast_ability_locked(bot, bot.ability_slots[key])
                bot.target_id = pull.id
                if (self._target_distance(bot, pull) > 1.45
                        or self._line_of_sight_blocked_locked(bot.x, bot.z, pull.x, pull.z)):
                    bots.steer(bot, *self._approach_direction(bot, pull.x, pull.z))
                continue
            bot.target_id = None
            leader = min(leaders, key=lambda p: self._distance(p, bot))
            foe = min(self.enemies.values(), key=lambda e: self._distance(e, leader))
            distance = max(.01, self._distance(leader, foe))
            dx, dz = (foe.x - leader.x) / distance, (foe.z - leader.z) / distance
            depth = {"tank": .9, "healer": 4.7}.get(bot.bot_role, 2.8)
            key = leader.id, depth
            rank = ranks.get(key, 0)
            ranks[key] = rank + 1
            side = (1.85 if rank % 2 == 0 else -1.85) * (1 + rank // 2)
            if depth == 2.8:
                side = -side
            # Narrow the formation against a wall or a pillar. Do not send a
            # companion past the leader or around cover to reach its slot.
            for scale in (1., .6, .3, 0.):
                x = leader.x + (side * dz - depth * dx) * scale
                z = leader.z - (side * dx + depth * dz) * scale
                if math.hypot(x, z) > self.constants["arenaRadius"] - .7:
                    continue
                if self._line_of_sight_blocked_locked(leader.x, leader.z, x, z):
                    continue
                if any(math.hypot(x-o["x"], z-o["z"]) < self._prop_clearance(bot, o)
                       for o in self.map_objects if o.get("blocksMovement")):
                    continue
                if math.hypot(x - bot.x, z - bot.z) > .42:
                    bots.steer(bot, *self._approach_direction(bot, x, z))
                break

    def _tick_players_locked(self, now: float, dt: float) -> None:
        if self.stage == "boss" and self._phase == 2 and self.chamber.boss in self.guarded_bosses:
            guards = [e for e in self.enemies.values() if e.type in self.shield_breakers]
            for bot in self.players.values():
                if bot.is_bot and guards and not bot.dead and not bot.casting and now >= bot.think_at:
                    bot.target_id = min(guards, key=lambda e: self._distance(bot, e)).id
        if self.stage == "boss" and self.ground_effects:
            for bot in self.players.values():
                if bot.is_bot:
                    self._dodge_boss_locked(bot, now)
        # Teams without a tank retain their usual target-selection shortcut.
        # After contact, normal healing, dodging and class rotations take over.
        if any(e.alerted for e in self.enemies.values()):
            self._tank_pull = None
        else:
            leaders = [p for p in self.players.values() if self._is_present_locked(p) and not p.dead and not p.is_bot]
            tank = self._has_tank_locked()
            if self._tank_pull and (not tank or self._tank_pull not in self.enemies):
                self._tank_pull = None
            if leaders and (tank or not any(p.target_id in self.enemies for p in leaders)):
                self._regroup_locked(leaders, now, self.enemies.get(self._tank_pull))
        super()._tick_players_locked(now, dt)
        if self.stage == "gate":
            inside = self._gate_heroes_locked()
            if self.ritual.locked:
                active = [p for p in self.players.values()
                          if not p.dead and not p.is_bot and self._is_present_locked(p)]
                self.ritual.tick(active, now)
                self._in_gate = inside
                return
            if inside - self._in_gate:
                self._enter_locked(self.wave["number"] + 1)
            else:
                self._in_gate = inside

    def _tick_enemies_locked(self, now: float, dt: float) -> None:
        super()._tick_enemies_locked(now, dt)
        if self.stage == "trash" or (self.stage == "boss" and self.linked_pull):
            self._link_pull_locked()
        if self.stage == "boss":
            boss = next((e for e in self.enemies.values() if e.boss), None)
            if not boss:
                return
            if boss.type == "spire_stag" and boss.phase == 2 and boss.hp <= boss.max_health * .25:
                boss.phase = 3
                boss.last_special = self.chamber.rotation[-1]
                boss.special_attack_at = min(boss.special_attack_at, now + 1)
            if self._phase != boss.phase:
                self._phase = boss.phase
                self.wave["hint"] = self.chamber.phase_hint
                if boss.type == "spire_stag" and boss.phase == 3:
                    boss.armor = 0
                if boss.phase == 2:
                    if boss.type == "spire_eagle":
                        boss.threat.clear()
                        # The wyvern switches to a distant visible hero. A fresh
                        # hit or heal can take threat immediately after the swap.
                        distant = max(self._visible_allies_locked(boss, now),
                                      key=lambda p: self._distance(p, boss), default=None)
                        if distant:
                            boss.target_id = distant.id
                    self._reinforce_locked(boss, now)

    def _link_pull_locked(self):
        # A pack fights as a unit, including companions outside vision range.
        target = next((e.target_id for e in self.enemies.values() if e.alerted and e.target_id), None)
        if target:
            for enemy in self.enemies.values():
                if not enemy.alerted:
                    enemy.target_id, enemy.alerted = target, True

    def _visible_allies_locked(self, boss: Enemy, now: float) -> list[Player]:
        return [p for p in self.players.values() if self._is_present_locked(p) and not p.dead
                and p.id != boss.target_id and not self._is_stealthed_locked(p, now)
                and not self._line_of_sight_blocked_locked(boss.x, boss.z, p.x, p.z)]

    def _start_enemy_cast_locked(self, enemy, target, ability_id, now):
        if ability_id in self.marks:
            # Prefer a non-tank for marks when another hero is visible.
            allies = self._visible_allies_locked(enemy, now)
            if allies:
                target = allies[(enemy.rotation_index // 2) % len(allies)]
        super()._start_enemy_cast_locked(enemy, target, ability_id, now)

    def _warn_locked(self, source_id, ability_id, shapes, damage, now):
        source = self.enemies.get(source_id)
        if ability_id not in self.boss_attacks:
            scale = BOSS_BASIC_DAMAGE if source and source.boss else GUARD_DAMAGE
            return super()._warn_locked(source_id, ability_id, shapes, damage * scale, now)
        allies = self._visible_allies_locked(source, now) if ability_id in self.multi_target else []
        shapes = self.attack_pattern(ability_id, source, shapes[0], allies, self.map_objects)
        super()._warn_locked(source_id, ability_id, shapes, damage * BOSS_SPECIAL_DAMAGE, now)
        pulse_hits = {}
        for effect in self.ground_effects[-len(shapes):]:
            if self.boss_attacks[ability_id].get("lethal"):
                effect["lethal"] = True
            if delay := effect.pop("_delay", 0):
                if ability_id in ("boss_inferno", "boss_lava_bomb", "boss_rain_of_fire"):
                    # Overlapping pools hit once per pulse, even at their intersection.
                    effect["_hit"] = pulse_hits.setdefault(delay, set())
                for field in ("duration", "impactAt", "expiresAt"):
                    effect[field] += delay

    def _resolve_warnings_locked(self, now: float) -> None:
        # A moving mark tracks its carrier. The carrier and their companions
        # are safe at the eye, so a lone player never takes unavoidable damage.
        for effect in self.ground_effects:
            if "markedPlayerId" not in effect:
                continue
            carrier = self.players.get(effect["markedPlayerId"])
            if carrier and not carrier.dead and self._is_present_locked(carrier):
                effect.update(x=carrier.x, z=carrier.z)
                effect["_hit"].add(carrier.id)
                effect["_hit"].update(pet.id for pet in carrier.battle.summons)
            else:
                del effect["markedPlayerId"]  # The mark lands where it was dropped.
        super()._resolve_warnings_locked(now)

    def _warning_damage_locked(self, player: Player, effect: dict, source: Enemy | None,
                               scale: float, now: float) -> float:
        ability = effect["abilityId"]
        if effect.get("lethal"):
            # The normal contact check has already excluded Ice Block. Ignore
            # absorption and burst caps, but preserve full immunity and the
            # shared death, credit, wipe and revive handling in Game.
            if tactics.protected(player, now) or tactics.active(player, "paladin_divine_shield", now):
                return 0
            raw = self._mechanic_damage(self.constants["raidScaling"]["lethalDamage"])
            taken = min(player.hp, self._mitigate(raw, self._effective_armor(player, now)))
            player.hp -= taken
            return taken
        if ability == "auto_attack" and source and source.boss:
            scale *= self.boss_auto_multiplier
        elif ability in self.boss_attacks:
            # The same raw hit for every target. Armor, defensive
            # spells and health determine how much of a life bar it costs.
            attack = self.boss_attacks[ability]
            floor = attack.get("minDamage", BOSS_SPECIAL_MIN_DAMAGE)
            if effect.get("_carrier") == player.id:
                # The marked hero cannot dodge their own blast.
                floor = attack.get("carrierDamage", floor)
            effect = dict(effect, damage=max(effect["damage"], self._mechanic_damage(floor)))
        taken = super()._warning_damage_locked(player, effect, source, scale, now)
        if taken > 0 and player.hp > 0:
            if ability in self.push_attacks or (source and source.type == self.quake_guard and ability == "enemy_quake"):
                self._knock_back_locked(player, effect, source)
        return taken

    def _knock_back_locked(self, player: Player, effect: dict, source: Enemy) -> None:
        dx, dz = player.x - effect["x"], player.z - effect["z"]
        angle = math.atan2(dx, dz) if dx or dz else source.facing
        self._interrupt_movement_locked(player)
        player.charge = None
        # Short steps prevent tunnelling straight through a column.
        for _ in range(10):
            player.x += .4 * math.sin(angle)
            player.z += .4 * math.cos(angle)
            self._push_out_of_map_objects_locked(player)
            self._clamp_actor_to_arena_locked(player)

    def _pack_hint(self) -> str:
        return self.guard_hints[self.chamber.packs[self.pack - 1][0]]

    def _broadcast_locked(self) -> dict[str, Any]:
        snapshot = super()._broadcast_locked()
        room = self.chamber
        number = max(1, self.wave["number"])
        stage = self.stage if self.wave["number"] else "trash"
        pack = self.pack if self.wave["number"] else 1
        links = []
        if stage == "trash":
            objective = f"Clear pack {pack} of {len(room.packs)}"
            hint = self._pack_hint() if self.wave["number"] else f"Prepare your party for {room.name}."
        elif stage == "boss":
            objective = f"Defeat {room.boss_name}"
            hint = self.wave["hint"]
            boss = next((e for e in self.enemies.values() if e.boss), None)
            if boss:
                links = [dict(fromX=round(x, 2), fromZ=round(z, 2), toX=round(boss.x, 2), toZ=round(boss.z, 2))
                         for x, z in self._protection_sources(boss)]
                if boss.casting:
                    hint = boss.casting.get("hint", hint)
        elif stage == "gate":
            objective = f"Enter {self.rooms[number].name}"
            hint = "Walk through the open gate to bring the party with you."
        else:
            objective = f"{self.title} cleared"
            hint = self.ending
        raid = dict(room=number, total=len(self.rooms), roomName=room.name, bossId=room.boss, bossName=room.boss_name,
                    stage=stage, pack=pack, packs=len(room.packs), objective=objective, hint=hint, links=links,
                    cleared=number if stage in ("gate", "victory") else number - 1)
        raid["seals"] = self.ritual.describe(stage == "gate", time.monotonic())
        if stage == "gate" and self.ritual.locked:
            raid.update(objective=f"Quench the {self.ritual_type.names[self.ritual.room]} seal",
                        hint="Use Quench or stand in the glowing pool. Hold still for 2 seconds.")
        if stage == "victory":
            raid["reward"] = f"{len(self.rooms)} bosses defeated"
        snapshot["raid"] = raid
        return snapshot

    def _personalize_locked(self, snapshot: dict, player_id: str | None, include_static: bool) -> dict:
        snapshot = super()._personalize_locked(snapshot, player_id, include_static)
        player = self.players.get(player_id)
        if player and (target := self._pull_target_locked(player)):
            snapshot["raid"] = dict(snapshot["raid"], pull=dict(
                target=target.id, name=target.name, active=self._tank_pull is not None))
        if include_static:
            snapshot["raidGuide"] = self._guide
            snapshot["attributes"] = PVP_ATTRIBUTES
        snapshot.update(buildPoints=BUILD_POINTS, maxSpells=MAX_PVP_SPELLS)
        return snapshot

    async def handle_message(self, player_id: str, msg: dict[str, Any]) -> None:
        kind = msg.get("type")
        if kind in BUILD_ACTIONS:
            async with self._lock:
                player = self.players.get(player_id)
                if player and not player.is_bot and self._is_present_locked(player):
                    self._edit_build_locked(player, msg)
            return
        if kind in ("choose_upgrade", "choose_lobby_upgrade", "remove_lobby_upgrade", "reset_lobby_upgrades"):
            return
        if kind == "cast_ability" and self.match_state != "running":
            return
        if kind not in ("raid_advance", "raid_quench", "raid_retry", "raid_pull"):
            return await super().handle_message(player_id, msg)
        async with self._lock:
            player = self.players.get(player_id)
            if not player or player.is_bot or not self._is_present_locked(player):
                return
            if kind == "raid_pull":
                target = self._pull_target_locked(player)
                if target and target.id == msg.get("target"):
                    self._tank_pull = target.id
            elif self.match_state == "running" and self.stage == "gate" and not player.dead:
                self._gate_action_locked(player, msg)
            elif kind == "raid_retry" and self.match_state == "defeat":
                self._enter_locked(self.wave["number"], retry=True)

    def _gate_action_locked(self, player: Player, msg: dict[str, Any]) -> None:
        if msg["type"] == "raid_advance" and not self.ritual.locked:
            self._enter_locked(self.wave["number"] + 1)
        elif msg["type"] == "raid_quench" and msg.get("room") == self.wave["number"]:
            self.ritual.begin(player, time.monotonic())

    def _preview_locked(self, number: int) -> None:
        self._enter_locked(number)

    async def debug_action(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        if action == "add_bot":
            async with self._lock:
                hero = payload.get("classId", "warrior")
                if not isinstance(hero, str) or hero not in self.classes:
                    return {"ok": False}
                bot = self.add_player_locked(bot=True)
                self._equip_bot_locked(bot, hero)
                return {"ok": True, "playerId": bot.id}
        if action not in ("raid_room", "raid_clear", "force_wave_start", "force_wave_complete"):
            return await super().debug_action(action, payload)
        async with self._lock:
            if self.match_state != "running":
                return {"ok": False}
            if action in ("raid_room", "force_wave_start"):
                number = payload.get("room", payload.get("waveNumber", 1))
                stage = payload.get("stage", "trash")
                if type(number) is not int or not 1 <= number <= len(self.rooms) or stage not in ("trash", "boss", "gate"):
                    return {"ok": False}
                self._preview_locked(number)
                if stage != "trash":
                    self.enemies.clear()
                    self._spawn_boss_locked(time.monotonic())
                if stage != "gate":
                    return {"ok": True}
            for eid in list(self.enemies):
                self._kill_enemy_locked(eid)
            return {"ok": True}



class RaidGame(MoltenEncounters, MoltenGuards, RaidExpedition):
    title = "Molten Core"
    armor_reward = "molten"
    heal_between_rooms = False
    zone = "embervault"
    rooms = CHAMBERS
    guards = GUARDS
    guard_hints = GUARD_HINTS
    guard_attacks = GUARD_ATTACKS
    healer = HEALER
    boss_attacks = BOSS_ATTACKS
    attack_pattern = staticmethod(pattern)
    multi_target = ("boss_hand", "boss_rain_of_fire")
    marks = ("boss_living_bomb", "boss_blink", "boss_teleport", "boss_pyroblast")
    push_attacks = ("boss_wrath", "boss_hand", "boss_living_bomb")
    extra_guards = False
    linked_pull = True
    ending = "Ragnaros has fallen. The fires of the Core subside."
