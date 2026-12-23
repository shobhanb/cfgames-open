"""Plain data the assignment rules work on."""

import datetime as dt
from dataclasses import dataclass
from uuid import UUID


@dataclass(frozen=True, slots=True)
class HeatSlot:
    id: UUID
    short_name: str  # e.g. "Fri PM"
    start_time: dt.datetime
    max_athletes: int | None  # None means no limit


@dataclass(frozen=True, slots=True)
class TimePreference:
    preference_nbr: int  # 0 is the most wanted
    preference: str  # a heat short name, or "NA"


@dataclass(frozen=True, slots=True)
class AthletePreferences:
    crossfit_id: int
    name: str
    preferences: tuple[TimePreference, ...]


@dataclass(frozen=True, slots=True)
class JudgeProfile:
    id: UUID
    crossfit_id: int
    name: str
    preferred: bool


@dataclass(frozen=True, slots=True)
class ExistingAssignment:
    """A row already saved for the event: an athlete, a judge, both or neither."""

    id: UUID
    heat_id: UUID
    athlete_crossfit_id: int | None
    judge_crossfit_id: int | None
