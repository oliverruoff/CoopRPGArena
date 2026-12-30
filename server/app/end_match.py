"""A running match can be abandoned by all connected human participants."""


def eligible(player) -> bool:
    # Fallen players still own a seat and must consent too.
    return not player.is_bot and not player.spectator and player.disconnected_at is None


def _tally(players) -> tuple[int, int]:
    votes = [p.end_match_vote for p in players.values() if eligible(p)]
    return sum(votes), len(votes)


def unanimous(players) -> bool:
    count, required = _tally(players)
    return count == required > 0


def vote(players, player, value) -> bool:
    if not eligible(player) or not isinstance(value, bool):
        return False
    player.end_match_vote = value
    return value and unanimous(players)


def snapshot(players, player_id: str | None) -> dict:
    count, required = _tally(players)
    viewer = players.get(player_id)
    can_vote = viewer is not None and eligible(viewer)
    return dict(count=count, required=required, voted=can_vote and viewer.end_match_vote, canVote=can_vote)
