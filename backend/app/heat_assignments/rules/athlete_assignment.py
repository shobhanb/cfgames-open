"""The athlete pass: place every available athlete who is not in a heat yet."""

import random
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from operator import attrgetter

from .athlete_placement import (
    AthletePlacement,
    HeatCapacity,
    assign_athlete_to_heat,
    assign_preferred_athlete_to_heat,
    build_heats_by_preference_index,
)
from .athlete_preferences import SkippedAthlete, filter_available_athletes, group_by_priority
from .data import AthletePreferences, ExistingAssignment, HeatSlot


@dataclass(frozen=True, slots=True)
class AthleteAssignmentPlan:
    # In the order they were made, which is the order they should be saved in.
    placements: list[AthletePlacement]
    # Athletes who marked themselves as not available.
    skipped: list[SkippedAthlete]
    # Preferred athletes whose requested time has no heat with space.
    unmatched_preferred: list[AthletePreferences]


def assign_athletes(
    heats: Sequence[HeatSlot],
    athletes: Mapping[int, AthletePreferences],
    preferred_start_times: Mapping[int, str],
    preferred_judge_ids: Collection[int],
    existing: Sequence[ExistingAssignment],
    rng: random.Random,
) -> AthleteAssignmentPlan:
    """Decide a heat for each athlete, leaving existing assignments as they are.

    1. Preferred athletes, by requested start time, or by preference if they have not given one.
    2. Preferred judges who are also competing, by preference.
    3. Everyone else, by preference, in random order.

    Athletes stay out of the plan when every heat they asked for is full. heats must be in
    start-time order. preferred_start_times has an entry for every preferred athlete, which is
    "" when they have not requested a time.
    """
    available, skipped = filter_available_athletes(athletes)
    already_assigned = {row.athlete_crossfit_id for row in existing if row.athlete_crossfit_id}
    groups = group_by_priority(
        [athlete for athlete in available.values() if athlete.crossfit_id not in already_assigned],
        preferred_athlete_ids=preferred_start_times.keys(),
        preferred_judge_ids=preferred_judge_ids,
    )

    capacity = HeatCapacity(heats, existing)
    heats_by_preference = build_heats_by_preference_index(heats)
    placements: list[AthletePlacement] = []
    unmatched_preferred: list[AthletePreferences] = []

    for athlete in sorted(groups.preferred, key=attrgetter("crossfit_id")):
        start_time = preferred_start_times[athlete.crossfit_id]
        if start_time:
            placement = assign_preferred_athlete_to_heat(athlete, start_time, heats, capacity)
            if placement is None:
                unmatched_preferred.append(athlete)
        else:
            placement = assign_athlete_to_heat(athlete, heats_by_preference, capacity)
        if placement:
            placements.append(placement)

    shuffled = list(groups.everyone_else)
    rng.shuffle(shuffled)
    for athlete in [*sorted(groups.preferred_judges, key=attrgetter("crossfit_id")), *shuffled]:
        placement = assign_athlete_to_heat(athlete, heats_by_preference, capacity)
        if placement:
            placements.append(placement)

    return AthleteAssignmentPlan(placements, skipped, unmatched_preferred)
