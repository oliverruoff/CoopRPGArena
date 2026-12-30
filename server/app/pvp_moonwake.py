"""The two walkable, solid terraces in Moonwake Temple."""
import math


CENTER = 8.0
HALF_WIDTH = 10.5
HALF_DEPTH = 5.0
RAMP = 3.0
HEIGHT = 2.4
SLOPE = HEIGHT / RAMP
PERIOD = 12.0
WARD_RADIUS = 2.0
PROTECTION = .25
COVER = ((-5.75, 0.0, 1.4), (5.75, 0.0, 1.4),
         *((x, z, 1.25) for x in (-12.6, 12.6) for z in (-5.25, 5.25)))


def terrain():
    return dict(center=CENTER, halfWidth=HALF_WIDTH, halfDepth=HALF_DEPTH, ramp=RAMP, height=HEIGHT,
                wardRadius=WARD_RADIUS, period=PERIOD, protection=PROTECTION)


def height(x, z):
    inset = min(HALF_WIDTH - abs(x), HALF_DEPTH - abs(abs(z) - CENTER))
    return max(0.0, min(HEIGHT, inset * SLOPE))


def blocks(a, b):
    """Clip the torso ray to the five solid faces of either terrace."""
    ay, by = a.y + 1.15, b.y + 1.15
    if min(ay, by) > HEIGHT or max(abs(a.z), abs(b.z)) < CENTER - HALF_DEPTH:
        return False
    for z in (-CENTER, CENTER):
        # A horizontal slice at y has both half-extents reduced by y/slope.
        near, far = 0.0, 1.0
        for start, end in (
            (ay - HEIGHT, by - HEIGHT),
            (ay/SLOPE + a.x - HALF_WIDTH, by/SLOPE + b.x - HALF_WIDTH),
            (ay/SLOPE - a.x - HALF_WIDTH, by/SLOPE - b.x - HALF_WIDTH),
            (ay/SLOPE + a.z - z - HALF_DEPTH, by/SLOPE + b.z - z - HALF_DEPTH),
            (ay/SLOPE - a.z + z - HALF_DEPTH, by/SLOPE - b.z + z - HALF_DEPTH),
        ):
            if start > 0 and end > 0:
                break
            if start > 0:
                near = max(near, start / (start - end))
            elif end > 0:
                far = min(far, start / (start - end))
            if near > far:
                break
        else:
            return True
    return False


def ward_z(elapsed):
    return CENTER if int(elapsed // PERIOD) % 2 == 0 else -CENTER


def protected(target, elapsed):
    return math.hypot(target.x, target.z - ward_z(elapsed)) <= WARD_RADIUS


def approach(bot, target, elapsed):
    """Take a useful flank, but don't abandon a chase to run across the map."""
    z = ward_z(elapsed)
    to_ward = math.hypot(bot.x, bot.z - z)
    direct = math.hypot(target.x - bot.x, target.z - bot.z)
    # Once the ward falls behind us, commit to the target instead of
    # repeatedly turning back as we cross the edge of the circle.
    ahead = (target.z - bot.z) * (z - bot.z) - (target.x - bot.x) * bot.x
    if (direct > 10 and to_ward > WARD_RADIUS and ahead > 0
            and to_ward < bot.stats["moveSpeed"] * (PERIOD - elapsed % PERIOD - 1)
            and to_ward + math.hypot(target.x, target.z - z) < direct + 5.5):
        return 0.0, z
    return target.x, target.z
