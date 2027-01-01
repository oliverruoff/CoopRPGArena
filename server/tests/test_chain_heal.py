import time

import pytest

from app import tactics
from app.game import Game
from app.pvp_game import PvPGame
from app.raid import RaidGame


SPELL = tactics.CHAIN_HEAL


@pytest.fixture(params=[Game, PvPGame])
def party(request):
    game = request.param()
    if isinstance(game, PvPGame):
        game.selected_arena = "skyreach"
    caster, first, second, third, extra = [game.add_player_locked() for _ in range(5)]
    for player, x in zip(game.players.values(), (-15, -10, -2, 6, 9)):
        if isinstance(game, PvPGame):
            player.team = "blue"
        player.x, player.z = x, 0
        player.class_id = "shaman" if player is caster else "warrior"
        player.stats = dict(game.classes[player.class_id]["baseStats"])
        player.hp = 10
    caster.abilities = [SPELL]
    caster.ability_slots = {SPELL: 1}
    caster.ally_target_id = first.id
    caster.resource = caster.stats["maxResource"]
    caster.hp = caster.stats["maxHealth"]
    game.match_state = "running"
    return game, caster, first, second, third, extra


def cast(game, caster, before_finish=None):
    if isinstance(game, PvPGame):
        game._cast_locked(caster, 1, None)
    else:
        game._cast_ability_locked(caster, 1)
    assert caster.casting["abilityId"] == SPELL
    if before_finish:
        before_finish()
    if isinstance(game, PvPGame):
        game._tick_player_locked(caster, caster.casting["endAt"], 0)
    else:
        game._tick_players_locked(caster.casting["endAt"], 0)
    return [e for e in game.events if e["type"] == "heal" and e.get("abilityId") == SPELL]


def test_chain_uses_each_recipient_as_origin_and_stops_after_two_jumps(party):
    game, caster, first, second, third, extra = party
    # A full-health caster is closer, but both injured allies are reachable in sequence.
    # The third recipient is even beyond the shaman's own cast range.
    first.hp = first.stats["maxHealth"] - 1
    events = cast(game, caster)
    assert [e["targetId"] for e in events] == [first.id, second.id, third.id]
    assert [e["chainFromId"] for e in events] == [caster.id, first.id, second.id]
    assert [e["chainIndex"] for e in events] == [0, 1, 2]
    assert all(e["sourceId"] == caster.id and e["school"] == "nature" for e in events)
    base = 30 + .7 * caster.stats["spellPower"]
    assert first.hp == first.stats["maxHealth"]
    assert second.hp == pytest.approx(10 + base * .75)
    assert third.hp == pytest.approx(10 + base * .75**2)
    assert extra.hp == 10
    assert caster.healing_done == pytest.approx(1 + base * (.75 + .75**2))
    assert first.healing_received == 1
    assert second.healing_received == pytest.approx(base * .75)
    assert third.healing_received == pytest.approx(base * .75**2)
    assert extra.healing_received == caster.healing_received == 0
    state = game._snapshot_locked(first.id)
    if isinstance(game, PvPGame):
        assert state["players"][first.id]["statsSummary"]["healingReceived"] == 1
    else:
        assert state["matchStats"][first.id]["healingReceived"] == 1
    assert caster.resource == caster.stats["maxResource"] - 40
    assert caster.cooldowns[SPELL] > time.monotonic()


def test_chain_starts_on_self_and_does_not_cross_gaps_or_invalid_allies(party):
    game, caster, first, second, third, extra = party
    caster.ally_target_id = None
    first.x, first.hp = caster.x + 1, first.stats["maxHealth"]
    second.x = first.x + 8.01
    third.x, third.dead = first.x + 2, True
    extra.x = first.x + 3
    if isinstance(game, PvPGame):
        extra.team = "red"
    else:
        extra.spectator = True
    events = cast(game, caster)
    assert [(e["targetId"], e["amount"]) for e in events] == [(caster.id, 0), (first.id, 0)]
    assert caster.healing_done == 0


def test_chain_checks_sight_at_each_jump(party):
    game, caster, first, second, third, extra = party
    if isinstance(game, PvPGame):
        game.selected_arena = "blade_ridge"  # Pillar at (-8, 0).
    else:
        game.map_objects = [dict(x=-8, z=0, width=1, depth=2, blocksSight=True)]
    events = cast(game, caster)
    assert [e["targetId"] for e in events] == [first.id, caster.id]
    assert second.hp == 10


def test_chain_fizzles_if_primary_target_dies_during_cast(party):
    game, caster, first, *_ = party
    assert not cast(game, caster, lambda: setattr(first, "dead", True))
    assert caster.resource == caster.stats["maxResource"]
    assert SPELL not in caster.cooldowns


@pytest.mark.parametrize("kind", [Game, RaidGame, PvPGame])
def test_chain_heal_available_to_learn_or_load(kind):
    game = kind()
    caster = game.add_player_locked()
    caster.class_id = "shaman"
    if kind is Game:
        caster.level = 2
        caster.pending_upgrades = game._level_choices_locked(caster)
        game._choose_upgrade_locked(caster, "learn:" + SPELL)
    else:
        game._load_build_locked(caster, dict(classId="shaman", build=["spell:" + SPELL], abilitySlots={SPELL: 12}))
    assert SPELL in caster.ability_slots
