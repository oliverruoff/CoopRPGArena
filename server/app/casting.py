"""A timed cast freezes the current swing in both game modes."""


def swing_clock(player, now: float) -> float:
    return player.casting.get("startAt", now) if player.casting else now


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
