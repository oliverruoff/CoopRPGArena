"""Arena combat for a single wave, with the party's actual characters and map."""

import math
import random
import time
from copy import deepcopy

from . import bot_roles, bots, combat_stats, motion, tactics, wave_pickups
from .casting import stop_cast
from .game import Game, Player
from .pvp_game import PvPGame


class Challenger(Player):
    """A full arena combatant presented as an enemy to the wave client."""

    type = "challenger"
    armor_set = "default"
    boss = elite = False
    alerted = True
    hit_radius = 0

    @property
    def max_health(self):
        return self.stats["maxHealth"]

    @property
    def armor(self):
        return self.stats["armor"]


def mirror_build(opponent: Challenger, hero: Player) -> None:
    # Copy the learned build, including the effects contributing to current
    # stats. Never copy a profile, reconnect credentials or mutable player state.
    opponent.class_id = hero.class_id
    opponent.armor_set = hero.legacy.journal.armor_for(hero.class_id)
    opponent.combat_role = hero.combat_role
    opponent.level = hero.level
    opponent.bot_role = "tank" if combat_stats.is_tank(hero) else hero.bot_role
    for key in ("base_stats", "stats", "abilities", "ability_slots", "stat_ranks", "lobby_upgrades",
                "stat_buffs", "stance_multipliers", "stance_adds"):
        setattr(opponent, key, deepcopy(getattr(hero, key)))
    opponent.shapeshift_form = hero.shapeshift_form
    opponent.bond.presence = hero.bond.presence
    opponent.name = f"Mirror · {hero.name}"
    opponent.active_effects = [
        dict(effect, sourceId=opponent.id) for effect in hero.active_effects
        if effect["kind"] == "buff" and (effect.get("permanent") or
                                        any(b["abilityId"] == effect["abilityId"] for b in hero.stat_buffs))
    ]


def random_build(game: Game, opponent: Challenger, hero: Player, role: str, class_id: str) -> None:
    # Spend the same level budget through the regular co-op bot upgrade path.
    opponent.bot_role = role
    game._equip_bot_locked(opponent, class_id)
    game._starting_loadout_locked(opponent)
    opponent.name = "Challenger · " + game.classes[class_id]["name"]
    for _ in range(1, hero.level):
        game._give_xp_locked(opponent, game._level_xp(opponent.level))
        bots.upgrade(game, opponent)


class WaveDuel(PvPGame):
    """Use PvP targeting, casts, counters, summons and bot tactics for both sides.

    The wave still owns connections, XP, deaths, break votes and progression.
    The arena's roster is private and fixed at the start of the encounter.
    """

    # A levelling caster can have only a wand for offense (e.g. Priest).
    bot_ranges = {"mage": 13, "priest": 13, "warlock": 12, "shaman": 15}

    def __init__(self, game: Game, party: list[Player], xp: int, now: float):
        super().__init__()
        self.game = game
        self.match_state = "running"
        self.selected_arena = "waves"
        self._arena_spells = game.abilities
        self.classes = game.classes
        self.form_skills = game.form_skills
        self.first_blood = game.first_blood
        self.fallen = {}
        self.applied_buffs = {}
        mirror = game.wave["special"] == "mirror"
        game.wave.update(name="Mirror Wave" if mirror else "Challengers",
                         hint="Defeat your own party's doubles." if mirror else "Defeat a random team of heroes.",
                         hazard=None, aliveEnemies=len(party))
        game._surge_at = math.inf
        game.ground_effects.clear()
        self.ground_effects = game.ground_effects
        share, extra = divmod(xp, len(party))
        # A shuffled deck keeps teams varied without fixing them to a wave seed.
        deck = list(game.classes)
        if not mirror:
            random.shuffle(deck)
        for i, hero in enumerate(party):
            self.join(hero, now)
            game._enemy_seq += 1
            opponent = Challenger(f"enemy_{game._enemy_seq}", "", is_bot=True, team="red", mastery_enabled=False)
            if mirror:
                mirror_build(opponent, hero)
            else:
                class_id = deck[i % len(deck)]
                roles = [role for role, kits in bot_roles.KITS.items() if class_id in kits]
                role = random.choice(roles) if len(party) > 1 else "damage"
                random_build(game, opponent, hero, role, class_id)
            opponent.hp = opponent.max_health
            opponent.resource = (max(game.constants["pveOpeningRage"], hero.resource if mirror else 0)
                                 if opponent.class_id == "warrior" else opponent.stats["maxResource"])
            opponent.auto_attack_at = now + opponent.stats["autoAttackInterval"]
            opponent.xp = share + (i < extra)
            opponent.x, opponent.z = game._spawn_position_locked(i)
            opponent.facing = math.atan2(hero.x - opponent.x, hero.z - opponent.z)
            opponent.think_at = now + .4
            self.players[opponent.id] = game.enemies[opponent.id] = opponent
            self.applied_buffs[opponent.id] = list(opponent.stat_buffs)
            self._resolve_arena_position_locked(opponent, 0)

    def join(self, hero, now):
        hero.team = "blue"
        hero.y = motion.rock_height(hero)
        hero.target_id = None
        hero.charge = None
        if hero.casting:
            stop_cast(hero, now)
        # Co-op tracks Ice Block with an immobilize buff. The arena uses a
        # shield and a stun instead. Transfer only the time still remaining.
        if block := tactics.active(hero, tactics.ICE_BLOCK, now):
            hero.stat_buffs[:] = [b for b in hero.stat_buffs if b["abilityId"] != tactics.ICE_BLOCK]
            hero.shield_ability = tactics.ICE_BLOCK
            hero.shield = self.abilities[tactics.ICE_BLOCK]["effects"][0]["amount"]
            hero.stun_until = hero.shield_until = block["endAt"]
        self.players[hero.id] = hero
        self.applied_buffs[hero.id] = list(hero.stat_buffs)

    @property
    def pillars(self):
        return [(o["x"], o["z"], o.get("radius", 1)) for o in self.game.map_objects if o.get("blocksSight")]

    def _has_los_locked(self, a, b):
        return not self.game._line_of_sight_blocked_locked(a.x, a.z, b.x, b.z)

    @staticmethod
    def _is_enemy_locked(a, b):
        return b.disconnected_at is None and PvPGame._is_enemy_locked(a, b)

    def _route_bot_locked(self, player, target, sight):
        bots.steer(player, *self.game._approach_direction(player, target.x, target.z))

    def _is_inside_arena_boundary_locked(self, x, z, clearance=0):
        return math.hypot(x, z) <= self.constants["arenaRadius"] - clearance

    def _surface_height_locked(self, x, z, previous_y):
        return 0

    def _resolve_arena_position_locked(self, player, dt, previous_x=None, previous_z=None):
        self.game._clamp_actor_to_arena_locked(player)
        self.game._push_out_of_map_objects_locked(player, jumping=bool(getattr(player, "jump", None)))
        player.y = motion.rock_height(player) if isinstance(player, Player) else 0

    def _rebuild_stats_locked(self, player):
        # Arena builds normally recompute from level one. Here remove only the
        # previous temporary modifiers, preserving levels, upgrades and relics.
        for buff in reversed(self.applied_buffs[player.id]):
            if stat := buff.get("stat"):
                player.stats[stat] = (player.stats[stat] - buff.get("add", 0)) / buff["multiplier"]
        buffs, player.stat_buffs = player.stat_buffs, []
        stance = (f"druid_{player.shapeshift_form}_form" if player.shapeshift_form else
                  "deathknight_frost_presence" if player.bond.presence == "frost" else None)
        self.game._set_stance_stats_locked(player, self.abilities[stance]["effects"][0] if stance else None)
        player.stat_buffs = buffs
        for buff in buffs:
            if stat := buff.get("stat"):
                player.stats[stat] = player.stats[stat] * buff["multiplier"] + buff.get("add", 0)
        self.applied_buffs[player.id] = list(buffs)

    def _emit_locked(self, event):
        if event["type"] == "damage" and event.get("sourceId") in self.game.players:
            self.game.players[event["sourceId"]].wave_damage += event["amount"]
            self.game._check_wave_leader_locked()
        self.game._emit_locked(event)

    def _damage_locked(self, source, target, raw, school, ability_id, *, periodic=False, pet=None):
        now = time.monotonic()
        before = source.damage_dealt
        amount = raw * 4 if wave_pickups.active(source, "fury", now) else raw
        super()._damage_locked(source, target, amount, school, ability_id, periodic=periodic, pet=pet)
        if source.damage_dealt > before and source.wave_buffs and ability_id != "wave_storm":
            wave_pickups.chain(self.game, source, target, raw, now)

    def _eliminate_locked(self, target, source=None):
        if isinstance(target, Challenger):
            # Defer roster changes until the whole spell (possibly AoE) resolves.
            target.dead = True
            self.fallen[target.id] = source.id if source else None
        else:
            super()._eliminate_locked(target, source)

    def resolve_deaths(self):
        for target, killer in self.fallen.items():
            self.game._kill_enemy_locked(target, killer)
        self.fallen.clear()

    def tick_team(self, team, now, dt):
        for player in team.values():
            if not self.game._is_present_locked(player):
                continue
            if player.id not in self.players:
                self.join(player, now)
            if player.is_bot and player.team == "blue":
                bots.upgrade(self.game, player)
            self._tick_player_locked(player, now, dt)
        self.resolve_deaths()

    def finish(self):
        self.game.ground_effects.clear()
        for p in self.players.values():
            if p.team != "blue":
                continue
            p.team = None
            p.target_id = p.charge = None
            p.stun_until = p.fear_until = p.slow_until = p.slow_percent = 0
            p.slow_expirations.clear()
            p.cover = bots.CoverPlan()
            if p.shield_ability == tactics.ICE_BLOCK:
                p.shield_ability = None
                p.shield = p.shield_until = 0
                if block := tactics.active(p, tactics.ICE_BLOCK, time.monotonic()):
                    p.stat_buffs.append({"abilityId": tactics.ICE_BLOCK, "endAt": block["endAt"]})
            p.active_effects[:] = [e for e in p.active_effects if e["sourceId"] in self.game.players]
            p.dots[:] = [dot for dot in p.dots if dot["sourceId"] in self.game.players]
            if p.casting:
                stop_cast(p, time.monotonic())
