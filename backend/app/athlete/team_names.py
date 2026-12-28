from __future__ import annotations

import re
from collections.abc import Collection, Sequence

from app.exceptions import bad_request_exception, conflict_exception

MAX_TEAM_NAME_LENGTH = 60
# The same pattern as the frontend's TeamNamePipe, which hides a leading "1. ".
_LEADING_NUMBER = re.compile(r"^\s*\d+\.?\s*")


def clean_team_name(name: str) -> str:
    return " ".join(name.split())


def team_name_key(name: str) -> str:
    """The name as the leaderboard shows it, ignoring case. Two names with one key look the same."""
    return _LEADING_NUMBER.sub("", clean_team_name(name)).casefold()


def resolve_target_teams(requested: Sequence[str], source: str, existing: Collection[str]) -> list[str]:
    """Return the teams to fill. A name that is not a team yet is a new team."""
    existing_by_key = {team_name_key(name): name for name in existing}
    new_by_key: dict[str, str] = {}
    targets: list[str] = []
    for raw in requested:
        name = raw if raw in existing else clean_team_name(raw)
        if name in targets:
            continue
        if name == source:
            raise bad_request_exception("The team you assign from cannot also be a team you assign to.")
        if name not in existing:
            key = team_name_key(name)
            if not key:
                raise bad_request_exception("A team name needs more than a number or spaces.")
            if len(name) > MAX_TEAM_NAME_LENGTH:
                raise bad_request_exception(f"Team names can have at most {MAX_TEAM_NAME_LENGTH} characters.")
            if key in existing_by_key:
                raise conflict_exception(
                    f'"{name}" looks the same as the team "{existing_by_key[key]}". Choose that team instead.'
                )
            if key in new_by_key:
                raise bad_request_exception(f'"{name}" and "{new_by_key[key]}" would look the same on the leaderboard.')
            new_by_key[key] = name
        targets.append(name)
    if not targets:
        raise bad_request_exception("Choose at least one team to assign to.")
    return targets
