"""Ground navigation stays on the correct bridge/tunnel layer during flight."""
from dataclasses import dataclass
from math import atan2, sqrt

from .combat_stats import mitigate
from .inputs import input_direction, movement_vector

# Keep the rendered arc and camera in client/src/jump.ts in sync.
GRAVITY = 25.
LIFT = 7.3
DURATION = 2 * LIFT / GRAVITY


@dataclass
class Jump:
    start: float
    floor: float
    direction: tuple[float, float]
    lift: float = LIFT

    def landing(self, floor):
        # Descending root. Re-evaluate as the player sails beyond a ledge.
        return self.start + (self.lift + sqrt(max(0, self.lift**2 + 2 * GRAVITY * (self.floor-floor)))) / GRAVITY


def rock_height(player):
    rock = player.on_rock
    if not rock:
        return 0.
    distance = ((player.x - rock["x"])**2 + (player.z - rock["z"])**2)**.5
    support = min(1., max(0., (rock["radius"] + .35 - distance) / (.65 * rock["radius"] + .35)))
    return rock.get("height", rock["radius"]) * support


def begin(player, now, floor):
    player.jump = Jump(now, floor, movement_vector(player.input, player.direction))
    player.jump_until = now + DURATION


def leave_ledge(player, start, previous_y, direction=(0., 0.), step=.35):
    """Keep the original height while navigation descends to a lower floor in steps."""
    if not player.jump and previous_y - player.y > step:
        player.jump = Jump(start, previous_y, direction, 0.)
        player.jump_until = player.jump.landing(player.y)


def heading(player, now):
    move = movement_vector(player.input, player.direction)
    if player.jump and now < player.jump_until:
        # Keep takeoff momentum even after releasing a key. Allow a short
        # input grace period for pressing jump and forward together.
        if player.jump.lift and player.jump.direction == (0., 0.) and now - player.jump.start < .12:
            player.jump.direction = move
        move = player.jump.direction
    if player.look is not None:
        player.facing = player.look
    elif move != (0., 0.):
        player.facing = atan2(*move)
    return move


def land(player, now, floor):
    """Return vertical ground lost once, excluding the height of the jump itself."""
    if not player.jump:
        return 0.
    if player.jump_until:
        player.jump_until = player.jump.landing(floor)
    if now >= player.jump_until:
        drop = max(0., player.jump.floor - floor)
        player.jump = None
        player.jump_until = 0
        return drop
    return 0.


def fall_damage(player, drop, tuning, armor):
    excess = max(0., drop - tuning["safeHeight"])
    raw = player.stats["maxHealth"] * excess * tuning["healthPerMeter"]
    return min(player.hp, mitigate(raw, armor))


def flight(player, now):
    jump = player.jump
    if not jump or now >= player.jump_until or player.dead or player.charge:
        return {"jumping": False, "jumpProgress": 0}
    elapsed = max(0., now - jump.start)
    return dict(jumping=True, jumpProgress=min(1., elapsed/DURATION),
                jumpTime=round(elapsed, 4), jumpBase=round(jump.floor, 3), jumpLift=jump.lift)


def aim(player, msg, now):
    look = input_direction(msg.get("look"))
    if look and not player.charge and now >= max(getattr(player, "stun_until", 0), getattr(player, "fear_until", 0)):
        player.facing = atan2(*look)
        return player.facing
    return None
