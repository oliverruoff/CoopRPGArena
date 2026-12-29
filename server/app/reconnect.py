"""Shared lifetime of a running arena and its browser recovery tickets."""

import secrets


RECONNECT_SECONDS = 30


def new_ticket() -> str:
    # Only the lookup id is shown to spectators. The secret stays with the owner.
    return secrets.token_urlsafe(9) + "." + secrets.token_urlsafe()


def returning_player(players, token: str, running: bool):
    for player in players:
        if player.reconnect_token == token:
            return player
        if running and player.disconnected_at is not None and player.rejoin_ticket == token:
            # A different tab is taking over a disconnected seat. Retire the
            # old socket identity so its retries can't steal the seat back.
            player.reconnect_token = secrets.token_urlsafe()
            player.rejoin_ticket = new_ticket()
            return player
    return None


def empty_since(players) -> float | None:
    """Only participants keep an arena alive, including fallen teammates."""
    last_drop = None
    for p in players:
        if p.spectator or getattr(p, "is_bot", False):
            continue
        if p.disconnected_at is None:
            return None
        last_drop = max(last_drop or 0, p.disconnected_at)
    return last_drop
