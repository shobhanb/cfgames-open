"""CFMF-shaped competition data.

Heat windows, time preferences and judge slots are the gym's real configuration; the people
are invented. Builders return unsaved rows with explicit IDs, so the same data can be written
to a database or converted to the plain data the assignment rules take.
"""

import datetime as dt
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID, uuid5

from sqlalchemy.ext.asyncio import AsyncSession

from app.athlete.models import Athlete
from app.athlete_prefs.constants import TIME_PREFS
from app.athlete_prefs.models import AthleteTimePref
from app.heat_assignments.models import HeatAssignments
from app.heats.models import Heats
from app.heats_setup.constants import HEATS_SETUP
from app.judge_availability.constants import JUDGE_TIMESLOTS
from app.judge_availability.models import JudgeAvailability
from app.judges.models import Judges
from app.preferred_athletes.models import PreferredAthletes

from .stable_random import StableRandom

AFFILIATE_ID = 31316
AFFILIATE_NAME = "CrossFit Monkey Flag"
OTHER_AFFILIATE_ID = 2539
YEAR = 2026
ORDINAL = 1

# 26.1 opens on Thursday 26 Feb 2026, so its heats run from Friday 27 Feb to Monday 2 Mar.
EVENT_START = dt.datetime(2026, 2, 26)
HEAT_DATES = {
    "Thu": dt.date(2026, 2, 26),
    "Fri": dt.date(2026, 2, 27),
    "Sat": dt.date(2026, 2, 28),
    "Sun": dt.date(2026, 3, 1),
    "Mon": dt.date(2026, 3, 2),
}

_ID_NAMESPACE = UUID("8d6c4b0e-6f0a-4f7e-9f57-0c6f1d3f5a11")


def stable_id(*parts: object) -> UUID:
    """Return the same ID for the same parts on every run."""
    return uuid5(_ID_NAMESPACE, "/".join(str(part) for part in parts))


def heat_time(day: str, time: str) -> dt.datetime:
    """heat_time("Fri", "17:30") is 5:30 PM on the event's Friday."""
    return dt.datetime.combine(HEAT_DATES[day], dt.time.fromisoformat(time))


def make_heat(
    short_name: str,
    time: str,
    max_athletes: int | None = 10,
    affiliate_id: int = AFFILIATE_ID,
    ordinal: int = ORDINAL,
) -> Heats:
    start_time = heat_time(short_name.split()[0], time)
    return Heats(
        id=stable_id("heat", affiliate_id, ordinal, start_time),
        short_name=short_name,
        start_time=start_time,
        affiliate_id=affiliate_id,
        year=YEAR,
        ordinal=ordinal,
        max_athletes=max_athletes,
    )


def make_athlete(crossfit_id: int, affiliate_id: int = AFFILIATE_ID, year: int = YEAR, **overrides: Any) -> Athlete:
    fields: dict[str, Any] = {
        "id": stable_id("athlete", crossfit_id, year),
        "crossfit_id": crossfit_id,
        "year": year,
        "affiliate_id": affiliate_id,
        "affiliate_name": AFFILIATE_NAME,
        "name": f"Athlete {crossfit_id}",
        "first_name": "Athlete",
        "last_name": str(crossfit_id),
        "gender": "F" if crossfit_id % 2 else "M",
        "division_id": 1,
        "age": 30,
    }
    return Athlete(**fields | overrides)


def make_preferences(crossfit_id: int, *preferences: str, first_nbr: int = 0) -> list[AthleteTimePref]:
    """Return one row per preference, most wanted first."""
    return [
        AthleteTimePref(
            id=stable_id("preference", crossfit_id, nbr),
            crossfit_id=crossfit_id,
            preference_nbr=nbr,
            preference=preference,
        )
        for nbr, preference in enumerate(preferences, start=first_nbr)
    ]


def make_preferred_athlete(crossfit_id: int, start_time: str, affiliate_id: int = AFFILIATE_ID) -> PreferredAthletes:
    return PreferredAthletes(
        id=stable_id("preferred", affiliate_id, crossfit_id),
        affiliate_id=affiliate_id,
        crossfit_id=crossfit_id,
        name=f"Athlete {crossfit_id}",
        start_time=start_time,
    )


def make_judge(crossfit_id: int, *, preferred: bool = False, affiliate_id: int = AFFILIATE_ID) -> Judges:
    return Judges(
        id=stable_id("judge", crossfit_id),
        affiliate_id=affiliate_id,
        crossfit_id=crossfit_id,
        name=f"Judge {crossfit_id}",
        preferred=preferred,
    )


def make_availability(judge: Judges, time_slot: str, *, available: bool) -> JudgeAvailability:
    return JudgeAvailability(
        id=stable_id("availability", judge.crossfit_id, time_slot),
        judge_id=judge.id,
        time_slot=time_slot,
        available=available,
    )


def make_assignment(
    heat: Heats,
    athlete: int | None = None,
    judge: int | None = None,
    *,
    locked: bool = False,
    published: bool = False,
) -> HeatAssignments:
    return HeatAssignments(
        id=stable_id("assignment", heat.id, athlete, judge),
        heat_id=heat.id,
        athlete_crossfit_id=athlete,
        athlete_name=None if athlete is None else f"Athlete {athlete}",
        judge_crossfit_id=judge,
        judge_name=None if judge is None else f"Judge {judge}",
        preference_nbr=None if athlete is None else 1,
        is_locked=locked,
        is_published=published,
    )


@dataclass
class Weekend:
    """Everything the assigners read for one event."""

    heats: list[Heats] = field(default_factory=list)
    athletes: list[Athlete] = field(default_factory=list)
    preferences: list[AthleteTimePref] = field(default_factory=list)
    preferred_athletes: list[PreferredAthletes] = field(default_factory=list)
    judges: list[Judges] = field(default_factory=list)
    availability: list[JudgeAvailability] = field(default_factory=list)
    assignments: list[HeatAssignments] = field(default_factory=list)

    async def save(self, session: AsyncSession) -> None:
        """Insert the rows in list order, which is the order unsorted queries return them in."""
        for rows in (
            self.heats,
            self.athletes,
            self.preferences,
            self.preferred_athletes,
            self.judges,
            self.availability,
            self.assignments,
        ):
            session.add_all(rows)
            await session.flush()


def cfmf_heats(interval: int | None = None, max_athletes: int | None = 10) -> list[Heats]:
    """Return the gym's standard weekend, optionally with a different interval or capacity."""
    heats = []
    for setup in HEATS_SETUP:
        day = str(setup["short_name"]).split()[0]
        current = heat_time(day, str(setup["start_time"]))
        end = heat_time(day, str(setup["end_time"]))
        while current < end:
            heats.append(make_heat(str(setup["short_name"]), current.strftime("%H:%M"), max_athletes))
            current += dt.timedelta(minutes=interval or int(setup["interval"]))
    return sorted(heats, key=lambda heat: heat.start_time)


# Every shape a preferred athlete's start time takes in practice, plus values that match nothing.
_PREFERRED_START_TIMES = [
    "Fri 6PM",
    "Fri 5:30PM",
    "Fri 6:45PM",
    "Sat 6AM",
    "Sat 6:30AM",
    "Sat 7PM",
    "Sun 8:00AM",
    "Mon 6PM",
    "Sun 12PM",
    "Mon 12AM",
    "Tue 7AM",
    "Sat",
    "Sat 0700",
    "",
]


def random_weekend(seed: int, max_people: int = 90) -> Weekend:
    """Return a randomised CFMF weekend. The same seed always gives the same data."""
    rng = StableRandom(seed)
    weekend = Weekend(
        heats=cfmf_heats(
            interval=rng.choice([15, 20, 30, 30, 30]),
            max_athletes=rng.choice([1, 2, 3, 5, 10, 10, None]),
        ),
    )
    if rng.chance(0.2):
        # Thursday has no judge time slot, so availability cannot rule anyone out.
        weekend.heats[:0] = [make_heat("Thu PM", "18:00", 5), make_heat("Thu PM", "18:30", None)]

    crossfit_ids = [1000 + number for number in range(rng.between(4, max_people))]
    rng.shuffle(crossfit_ids)
    for crossfit_id in crossfit_ids:
        weekend.athletes.append(make_athlete(crossfit_id))
        weekend.preferences.extend(_random_preferences(rng, crossfit_id))
        if rng.chance(0.15):
            weekend.preferred_athletes.append(make_preferred_athlete(crossfit_id, rng.choice(_PREFERRED_START_TIMES)))

    # Some judges compete in the event, some do not, and some belong to another gym.
    judge_ids = [cid for cid in crossfit_ids if rng.chance(0.25)] + [5000 + n for n in range(rng.between(0, 12))]
    for crossfit_id in judge_ids:
        judge = make_judge(
            crossfit_id,
            preferred=rng.chance(0.5),
            affiliate_id=OTHER_AFFILIATE_ID if rng.chance(0.1) else AFFILIATE_ID,
        )
        weekend.judges.append(judge)
        if rng.chance(0.8):
            weekend.availability.extend(
                make_availability(judge, time_slot, available=rng.chance(0.7))
                for time_slot in JUDGE_TIMESLOTS
                if rng.chance(0.9)
            )

    if rng.chance(0.7):
        weekend.assignments.extend(_random_assignments(rng, weekend, crossfit_ids))
    return weekend


def _random_preferences(rng: StableRandom, crossfit_id: int) -> list[AthleteTimePref]:
    if rng.chance(0.05):
        return []
    if rng.chance(0.1):
        return make_preferences(crossfit_id, "NA", "Sat AM")
    preferences = list(TIME_PREFS)
    rng.shuffle(preferences)
    preferences = preferences[: rng.between(1, len(preferences))]
    if rng.chance(0.1):
        # Preferences are matched to heats without regard to case.
        preferences = [preference if preference == "NA" else preference.lower() for preference in preferences]
    return make_preferences(crossfit_id, *preferences, first_nbr=1 if rng.chance(0.05) else 0)


def _random_assignments(rng: StableRandom, weekend: Weekend, crossfit_ids: list[int]) -> list[HeatAssignments]:
    """Return assignments left by earlier runs and manual edits, including untidy ones."""
    gym_judge_ids = [judge.crossfit_id for judge in weekend.judges if judge.affiliate_id == AFFILIATE_ID]
    assignments: dict[tuple[UUID, int | None, int | None], HeatAssignments] = {}
    athletes_in_heat: set[tuple[UUID, int]] = set()
    judges_in_heat: set[tuple[UUID, int]] = set()

    def add(heat: Heats, athlete: int | None, judge: int | None) -> None:
        if athlete is not None and (heat.id, athlete) in athletes_in_heat:
            return
        if judge is not None and (heat.id, judge) in judges_in_heat:
            judge = None
        if (heat.id, athlete, judge) in assignments:
            return
        if athlete is not None:
            athletes_in_heat.add((heat.id, athlete))
        if judge is not None:
            judges_in_heat.add((heat.id, judge))
        assignments[heat.id, athlete, judge] = make_assignment(
            heat, athlete, judge, locked=rng.chance(0.3), published=rng.chance(0.3)
        )

    def maybe_judge(probability: float) -> int | None:
        return rng.choice(gym_judge_ids) if gym_judge_ids and rng.chance(probability) else None

    for crossfit_id in crossfit_ids:
        if rng.chance(0.4):
            add(rng.choice(weekend.heats), crossfit_id, maybe_judge(0.5))
        if rng.chance(0.03):
            add(rng.choice(weekend.heats), crossfit_id, maybe_judge(0.5))  # Entered in two heats by hand.
    for _ in range(rng.between(0, 4)):
        add(rng.choice(weekend.heats), None, maybe_judge(0.7))  # The athlete was cleared from the row.
    return list(assignments.values())
