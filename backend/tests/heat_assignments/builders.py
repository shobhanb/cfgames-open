"""Short builders for the plain data the assignment rules take."""

from typing import Any
from uuid import UUID

from app.heat_assignments.rules.data import (
    AthletePreferences,
    ExistingAssignment,
    HeatSlot,
    JudgeProfile,
    TimePreference,
)
from tests.support.cfmf import heat_time, stable_id
from tests.support.stable_random import StableRandom


class NoShuffle(StableRandom):
    """Keeps lists in order and takes the first choice, so a test can state the exact outcome."""

    def choice(self, seq: Any) -> Any:
        return seq[0]

    def shuffle(self, x: Any) -> None:
        pass


def heat(short_name: str, time: str, max_athletes: int | None = 10) -> HeatSlot:
    """heat("Fri PM", "17:30") is the CFMF heat at 5:30 PM on the event's Friday."""
    start_time = heat_time(short_name.split()[0], time)
    return HeatSlot(stable_id("heat", start_time), short_name, start_time, max_athletes)


def athlete(crossfit_id: int, *preferences: str) -> AthletePreferences:
    """athlete(1, "Fri PM", "Sat AM") wants Friday evening first."""
    return AthletePreferences(
        crossfit_id=crossfit_id,
        name=f"Athlete {crossfit_id}",
        preferences=tuple(TimePreference(nbr, preference) for nbr, preference in enumerate(preferences)),
    )


def judge(crossfit_id: int, *, preferred: bool = False) -> JudgeProfile:
    return JudgeProfile(stable_id("judge", crossfit_id), crossfit_id, f"Judge {crossfit_id}", preferred)


def row(in_heat: HeatSlot, athlete_id: int | None = None, judge_id: int | None = None) -> ExistingAssignment:
    """Return a saved assignment."""
    return ExistingAssignment(row_id(in_heat, athlete_id), in_heat.id, athlete_id, judge_id)


def row_id(in_heat: HeatSlot, athlete_id: int | None) -> UUID:
    return stable_id("row", in_heat.id, athlete_id)
