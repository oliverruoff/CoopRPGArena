"""A timed cast freezes the current swing in both game modes."""


def swing_clock(player, now: float) -> float:
    if not player.casting:
        return now
    # PvP auto-attacks only start counting at the gates, even when a cast
    # began in preparation. Keep the actual startAt for channel timing.
    return min(now, player.casting.get("swingFrom", player.casting.get("startAt", now)))


def swing_state(player, now: float) -> dict[str, float]:
    interval = max(.01, player.stats.get("autoAttackInterval", 1.5))
    remaining = max(0, player.auto_attack_at - swing_clock(player, now))
    return {"remaining": round(remaining, 2), "interval": interval,
            "progress": max(0, min(1, 1 - remaining / interval))}


def stop_cast(player, now: float) -> None:
    # Only add the time actually spent casting, including interrupted channels.
    if player.casting:
        player.auto_attack_at += max(0, now - swing_clock(player, now))
        player.casting = None
