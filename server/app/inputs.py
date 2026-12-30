"""Small input checks shared by the two authoritative combat simulations."""

import math

PVP_ACTION_SLOTS = 12


def movement_keys(value: object) -> dict[str, bool]:
    if not isinstance(value, dict):
        return {}
    return {key: value.get(key) is True for key in ("up", "down", "left", "right")}


def ground_coordinates(value: object) -> tuple[float, float] | None:
    if not isinstance(value, dict):
        return None
    x, z = value.get("x"), value.get("z")
    if type(x) not in (int, float) or type(z) not in (int, float):
        return None
    try:
        x, z = float(x), float(z)
    except OverflowError:
        return None
    return (x, z) if math.isfinite(x) and math.isfinite(z) else None


def input_direction(value: object) -> tuple[float, float] | None:
    """Optional world-space heading. Clients choose a direction, never a speed."""
    pair = ground_coordinates(value)
    if not pair or max(abs(pair[0]), abs(pair[1])) > 1:
        return None
    length = math.hypot(*pair)
    if length < 1e-6:
        return None
    return pair[0] / length, pair[1] / length


def is_moving(keys: dict[str, bool]) -> bool:
    # Opposite keys cancel, even if a camera direction was sent alongside them.
    return (bool(keys.get("right")) != bool(keys.get("left"))
            or bool(keys.get("up")) != bool(keys.get("down")))


def movement_vector(keys: dict[str, bool], direction: tuple[float, float] | None) -> tuple[float, float]:
    if not is_moving(keys):
        return 0., 0.
    if direction is None:
        # Legacy clients and bots supply only world-aligned movement keys.
        dx = keys.get("right", False) - keys.get("left", False)
        dz = keys.get("up", False) - keys.get("down", False)
        length = math.hypot(dx, dz)
        direction = dx / length, dz / length
    return direction


def combat_events(events: list[dict], viewer: str | None, limit: int, after: int | None = None) -> list[dict]:
    """Debug/initial views include history. Live connections only need undelivered events."""
    if after is not None:
        if not events or events[-1]["id"] <= after:
            return []
        # Coalesced writes can span several ticks. Catch up from the whole bounded ring.
        start = max(0, after + 1 - events[0]["id"])
        recent = events[start:]
    else:
        recent = events[-limit:]
    return [event for event in recent
            if event["type"] != "cast_rejected" or event["sourceId"] == viewer]
