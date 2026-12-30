"""Molten Core, a cooperative ten-chamber expedition using the PvE combat loop."""
from __future__ import annotations

import math
import time
from typing import Any

from . import bots, tactics
from .game import Enemy, Game, Player
from .raid_attacks import BOSS_ATTACKS, pattern
from .raid_data import CHAMBERS, DRONE, GUARDS, GUARD_ATTACKS, HOUND, SEER, TICK, Chamber


GATE_Z = 22
GATE_RADIUS = 2.4
ENTRY_Z = -20


class RaidGame(Game):
    def __init__(self) -> None:
        super().__init__()
        # Raid relics belong to this party's run, never to the co-op profile database.
        self.profiles.path = ":memory:"
        self.bosses = {room.boss: room.boss_stats() for room in CHAMBERS}
        self.enemies_data = GUARDS.copy()
        self.enemy_attacks.update(GUARD_ATTACKS)
        self.enemy_attacks.update(BOSS_ATTACKS)
        self.constants["pveHealthPerAlly"] = {"boss": .86, "regular": .28}
        self._guide = [
            dict(id=room.boss, boss=room.boss_name, name=room.name, hint=room.hint, phaseHint=room.phase_hint,
                 guards=[dict(id=unit, name=GUARDS[unit]["name"])
                         for unit in dict.fromkeys(unit for pack in room.packs for unit in pack)],
                 attacks=[dict(id=key, name=BOSS_ATTACKS[key]["name"], hint=BOSS_ATTACKS[key]["hint"])
                          for key in room.rotation])
            for room in CHAMBERS
        ]
        self.stage = "trash"
        self.pack = 1
        self._rewarded_packs = 0
        self._in_gate: set[str] = set()
        self._phase = 1

    @property
    def chamber(self) -> Chamber:
        return CHAMBERS[max(1, self.wave["number"]) - 1]

    def _generate_map_locked(self) -> None:
        self._map_revision += 1
        self.map_objects = [
            dict(id=f"{self.chamber.boss}_{index}", type=kind, x=x, z=z, radius=radius,
                 blocksMovement=True, blocksSight=True, variant=index % 3)
            for index, (kind, x, z, radius) in enumerate(self.chamber.cover)
        ]

    def _restart_to_lobby_locked(self, keep_connected_spectators: bool = True) -> None:
        super()._restart_to_lobby_locked(keep_connected_spectators)
        self.map_objects = []
        self._map_revision += 1
        self.stage, self.pack = "trash", 1

    def _start_wave_locked(self, number: int) -> None:
        # Game starts the match with a built map and fresh level-one characters.
        if number == 1:
            for player in self.players.values():
                if self._is_present_locked(player):
                    self._give_xp_locked(player, sum(self.constants["levelXp"][:3]))
        self._enter_locked(number)

    def _enter_locked(self, number: int, *, retry: bool = False) -> None:
        first = self.wave["number"] == 0
        self.wave = dict(number=number, name=CHAMBERS[number - 1].name, zone="embervault",
                         state="active", boss=False, aliveEnemies=0, nextWaveAt=None)
        if not first:
            self._generate_map_locked()
        self.match_state = "running"
        self.match_stats = {}
        self._boss_slain = False
        self._phase = 1
        self._in_gate.clear()
        if not retry:
            self._rewarded_packs = 0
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
            self._restore_locked(player, now)
            player.wave_damage = 0
        self._spawn_pack_locked(1, now)

    def _restore_locked(self, player: Player, now: float) -> None:
        """Reset combat, retaining learned skills, assigned keys, upgrades and relics."""
        self._tick_stat_buffs_locked(player, math.inf)
        self._clear_shapeshift_locked(player)
        player.shield = player.shield_until = player.stealth_until = player.jump_until = 0
        player.auto_attack_haste_until = 0
        player.auto_attack_haste_multiplier = 1
        player.global_cooldown_until = player.think_at = 0
        player.cooldowns.clear()
        player.recent_hits.clear()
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
            pet.hp, pet.target_id = pet.max_health, None
        if demon := player.bond.demon:
            demon.x, demon.z = player.x, player.z
        player.input = {}
        player.direction = player.on_rock = player.charge = player.casting = None
        player.target_id = player.ally_target_id = None
        player.suppress_auto_target = player.dead = False
        player.hp = player.stats["maxHealth"]
        player.resource = (self.constants["pveOpeningRage"] if player.class_id == "warrior"
                           else player.stats["maxResource"])
        player.auto_attack_at = now + player.stats["autoAttackInterval"]

    def _spawn_pack_locked(self, pack: int, now: float) -> None:
        self.stage, self.pack = "trash", pack
        room = self.chamber
        roster = list(room.packs[pack - 1])
        size = sum(self._is_present_locked(p) for p in self.players.values())
        extras = [unit for unit in roster if unit != SEER]
        for i in range(min(3, size // 2)):
            roster.append(extras[i % len(extras)])
        # Pulls progress from the entry aisle to the far dais. A staggered front
        # leaves firing lanes through the columns and keeps healers in the rear.
        center = -7 + 14 * (pack - 1) / (len(room.packs) - 1)
        for i, unit in enumerate(roster):
            x = (i - (len(roster) - 1) * .5) * 2.6
            z = center + (2 if unit == SEER else (i % 2) * 1.2)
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

    def _spawn_boss_locked(self, now: float) -> None:
        self.stage = "boss"
        self.pack = len(self.chamber.packs)
        self.wave.update(boss=True, hint=self.chamber.hint)
        self._spawn_locked(self.chamber.boss, 0, 14, now)

    def _reinforcement_position_locked(self, boss: Enemy, angle: float) -> tuple[float, float]:
        # A boss can be pulled right up to a pillar or the outer rim. Search in
        # both directions, reserving room for each guard as it arrives.
        for radius in (4.5, 6, 8):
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

    def _reinforce_locked(self, boss: Enemy, now: float) -> None:
        units = {"vesper": (SEER,), "mycelia": (TICK,) * 3, "solkar": (DRONE, DRONE)}.get(boss.type, ())
        for i, unit in enumerate(units):
            angle = boss.facing + i * math.tau / len(units) + math.pi / 2
            x, z = self._reinforcement_position_locked(boss, angle)
            guard = self._spawn_locked(unit, x, z, now)
            guard.target_id, guard.alerted = boss.target_id, True
            if unit == DRONE:
                # Leave a casting window for solo players between the two volleys.
                guard.attack_interval = 4.5
                guard.attack_at = now + 2.5 + 2 * i
                guard.special_attack_at = now + 6 + 2 * i

    def _protection_sources(self, boss: Enemy) -> list[tuple[float, float]]:
        if boss.type == "kilnheart":
            return [(o["x"], o["z"]) for o in self.map_objects if o["type"] == "furnace"
                    and math.hypot(boss.x - o["x"], boss.z - o["z"]) <= 5]
        if boss.type == "solkar" and boss.phase == 2:
            return [(e.x, e.z) for e in self.enemies.values() if e.type == DRONE and e.hp > 0]
        return []

    def _damage_enemy_locked(self, player: Player, enemy: Enemy, raw: float, school: str,
                             threat_multiplier: float, ability_id: str | None = None) -> None:
        # Plague ticks already derive from the mitigated swing. Apply positional
        # bonuses once, before the usual armor, critical strike and threat rules.
        if enemy.boss and ability_id != "deathknight_plague_presence":
            if enemy.type == "azrak":
                dx, dz = player.x - enemy.x, player.z - enemy.z
                forward = dx * math.sin(enemy.facing) + dz * math.cos(enemy.facing)
                if forward < -.5 * math.hypot(dx, dz):  # rear 120-degree arc
                    raw *= 1.3
            elif self._protection_sources(enemy):
                raw *= .65 if enemy.type == "kilnheart" else .5
        super()._damage_enemy_locked(player, enemy, raw, school, threat_multiplier, ability_id)

    def _kill_enemy_locked(self, enemy_id: str, killer_id: str | None = None) -> None:
        boss = self.enemies.get(enemy_id)
        if boss and boss.boss:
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
        # Replaying a checkpoint cannot farm the same skill points twice.
        award = self.stage == "boss" or self.pack > self._rewarded_packs
        for p in self.players.values():
            if not self._is_present_locked(p):
                continue
            if award:
                self._give_xp_locked(p, self._level_xp(p.level) - p.xp)
            self._clear_player_dots_locked(p)
            if p.dead:
                p.dead = False
                p.hp = .45 * p.stats["maxHealth"]
            maximum = p.stats["maxHealth"]
            p.hp = min(maximum, p.hp + maximum * (.35 if self.stage == "trash" else 1))
            p.resource = min(p.stats["maxResource"], p.resource + .4 * p.stats["maxResource"])
        if self.stage == "trash":
            self._rewarded_packs = max(self.pack, self._rewarded_packs)
            if self.pack < len(self.chamber.packs):
                self._spawn_pack_locked(self.pack + 1, now)
            else:
                self._spawn_boss_locked(now)
            return
        self._award_wave_locked()
        if self.wave["number"] == len(CHAMBERS):
            self.stage = "victory"
            self.match_state = "victory"
            self.wave["state"] = "complete"
            self.match_stats = self._compute_match_stats_locked()
        else:
            self.stage = "gate"
            # Someone already on the threshold must leave and re-enter or press Advance.
            self._in_gate = self._gate_heroes_locked()

    def _gate_heroes_locked(self) -> set[str]:
        return {p.id for p in self.players.values() if self._is_present_locked(p) and not p.dead
                and not p.is_bot and math.hypot(p.x, p.z - GATE_Z) <= GATE_RADIUS}

    def _tick_players_locked(self, now: float, dt: float) -> None:
        if self.stage == "boss" and self.chamber.boss == "solkar" and self._phase == 2:
            drones = [e for e in self.enemies.values() if e.type == DRONE]
            for bot in self.players.values():
                if bot.is_bot and drones and not bot.dead and not bot.casting and now >= bot.think_at:
                    bot.target_id = min(drones, key=lambda e: self._distance(bot, e)).id
        # Companions wait for a human pull or target selection. Once combat
        # starts, normal co-op healing, dodging and class rotations take over.
        if not any(e.alerted for e in self.enemies.values()):
            leaders = [p for p in self.players.values() if self._is_present_locked(p) and not p.dead and not p.is_bot]
            if leaders and not any(p.target_id in self.enemies for p in leaders):
                for bot in self.players.values():
                    if not bot.is_bot or bot.dead or bot.casting or bot.charge:
                        continue
                    bots.upgrade(self, bot)
                    bot.think_at = now + .1
                    leader = min(leaders, key=lambda p: self._distance(p, bot))
                    if self.stage != "gate" and self._distance(leader, bot) > 3.5:
                        bots.steer(bot, *self._approach_direction(bot, leader.x, leader.z))
                    else:
                        bots.steer(bot, 0, 0)
        super()._tick_players_locked(now, dt)
        if self.stage == "gate":
            inside = self._gate_heroes_locked()
            if inside - self._in_gate:
                self._enter_locked(self.wave["number"] + 1)
            else:
                self._in_gate = inside

    def _tick_enemies_locked(self, now: float, dt: float) -> None:
        super()._tick_enemies_locked(now, dt)
        if self.stage == "trash":
            # A pack fights as a unit, including companions outside vision range.
            target = next((e.target_id for e in self.enemies.values() if e.alerted and e.target_id), None)
            if target:
                for enemy in self.enemies.values():
                    if not enemy.alerted:
                        enemy.target_id, enemy.alerted = target, True
        elif self.stage == "boss":
            boss = next((e for e in self.enemies.values() if e.boss), None)
            if not boss:
                return
            if boss.type == "solkar" and boss.phase == 2 and boss.hp <= boss.max_health * .25:
                boss.phase = 3
                boss.last_special = "boss_crown_rays"
                boss.special_attack_at = min(boss.special_attack_at, now + 1)
            if self._phase != boss.phase:
                self._phase = boss.phase
                self.wave["hint"] = self.chamber.phase_hint
                if boss.type == "rivetmaw" or boss.phase == 3:
                    boss.armor = boss.resistance = 0
                if boss.phase == 2:
                    self._reinforce_locked(boss, now)

    def _warn_locked(self, source_id, ability_id, shapes, damage, now):
        if ability_id not in BOSS_ATTACKS:
            return super()._warn_locked(source_id, ability_id, shapes, damage, now)
        boss = self.enemies[source_id]
        allies = [p for p in self.players.values() if self._is_present_locked(p) and not p.dead
                  and p.id != boss.target_id and not self._is_stealthed_locked(p, now)
                  and not self._line_of_sight_blocked_locked(boss.x, boss.z, p.x, p.z)]
        shapes = pattern(ability_id, boss, shapes[0], allies, self.map_objects)
        super()._warn_locked(source_id, ability_id, shapes, damage, now)
        for effect in self.ground_effects[-len(shapes):]:
            if delay := effect.pop("_delay", 0):
                for field in ("duration", "impactAt", "expiresAt"):
                    effect[field] += delay

    def _pack_hint(self) -> str:
        roster = self.chamber.packs[self.pack - 1]
        if SEER in roster:
            return "Interrupt Glass Stitch or focus the Glass Seer first."
        if HOUND in roster:
            return "Dodge the hounds' charge and pull them away from casters."
        return "Choose a target to lead your party. Step out of the striped areas."

    def _broadcast_locked(self) -> dict[str, Any]:
        snapshot = super()._broadcast_locked()
        room = self.chamber
        number = max(1, self.wave["number"])
        stage = self.stage if self.wave["number"] else "trash"
        pack = self.pack if self.wave["number"] else 1
        links = []
        if stage == "trash":
            objective = f"Clear pack {pack} of {len(room.packs)}"
            hint = self._pack_hint() if self.wave["number"] else "Prepare your party for the Chainworks."
        elif stage == "boss":
            objective = f"Defeat {room.boss_name}"
            hint = self.wave["hint"]
            boss = next((e for e in self.enemies.values() if e.boss), None)
            if boss:
                links = [dict(fromX=round(x, 2), fromZ=round(z, 2), toX=round(boss.x, 2), toZ=round(boss.z, 2))
                         for x, z in self._protection_sources(boss)]
                if boss.type == "kilnheart" and links:
                    hint = "Furnace linked! Pull Kilnheart more than 5 m away."
                elif boss.type == "solkar" and boss.phase == 2:
                    hint = ("Destroy the Forge Drones to break Solkar's 50% guard." if links
                            else "Guard broken. Focus Solkar and avoid the vents.")
                elif boss.type == "solkar" and boss.phase == 3:
                    hint = "Core exposed! Leave the cyan circle, then step back in."
                if boss.casting:
                    hint = boss.casting.get("hint", hint)
        elif stage == "gate":
            objective = f"Enter {CHAMBERS[number].name}"
            hint = "Walk through the open gate to bring the party with you."
        else:
            objective = "Molten Core cleared"
            hint = "The caldera is quiet. All ten chambers are clear."
        raid = dict(room=number, roomName=room.name, bossId=room.boss, bossName=room.boss_name,
                    stage=stage, pack=pack, packs=len(room.packs), objective=objective, hint=hint, links=links,
                    cleared=number if stage in ("gate", "victory") else number - 1)
        if stage == "gate":
            raid["reward"] = "+1 level · Choose a relic"
        elif stage == "victory":
            raid["reward"] = "10 bosses defeated"
        snapshot["raid"] = raid
        return snapshot

    def _personalize_locked(self, snapshot: dict, player_id: str | None, include_static: bool) -> dict:
        snapshot = super()._personalize_locked(snapshot, player_id, include_static)
        if include_static:
            snapshot["raidGuide"] = self._guide
        return snapshot

    async def handle_message(self, player_id: str, msg: dict[str, Any]) -> None:
        kind = msg.get("type")
        if kind in ("create_profile", "load_profile", "save_profile", "logout_profile", "toggle_talent"):
            return
        if kind == "cast_ability" and self.match_state != "running":
            return
        if kind not in ("raid_advance", "raid_retry"):
            return await super().handle_message(player_id, msg)
        async with self._lock:
            player = self.players.get(player_id)
            if not player or player.is_bot or not self._is_present_locked(player):
                return
            if kind == "raid_advance" and self.match_state == "running" and self.stage == "gate" and not player.dead:
                self._enter_locked(self.wave["number"] + 1)
            elif kind == "raid_retry" and self.match_state == "defeat":
                self._enter_locked(self.wave["number"], retry=True)

    async def debug_action(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        if action not in ("raid_room", "raid_clear", "force_wave_start", "force_wave_complete"):
            return await super().debug_action(action, payload)
        async with self._lock:
            if self.match_state != "running":
                return {"ok": False}
            if action in ("raid_room", "force_wave_start"):
                number = payload.get("room", payload.get("waveNumber", 1))
                stage = payload.get("stage", "trash")
                if type(number) is not int or not 1 <= number <= len(CHAMBERS) or stage not in ("trash", "boss", "gate"):
                    return {"ok": False}
                self._enter_locked(number)
                if stage != "trash":
                    self.enemies.clear()
                    self._spawn_boss_locked(time.monotonic())
                if stage != "gate":
                    return {"ok": True}
            for eid in list(self.enemies):
                self._kill_enemy_locked(eid)
            return {"ok": True}
