"""The rules must reproduce the outcomes recorded from the code they were extracted from."""

import hashlib
import json

import pytest

from app.heat_assignments.rules.athlete_assignment import assign_athletes
from app.heat_assignments.rules.athlete_preferences import organize_athlete_preferences
from app.heat_assignments.rules.data import ExistingAssignment
from app.heat_assignments.rules.judge_assignment import assign_judges
from app.heat_assignments.service import to_existing_assignments, to_heat_slots, to_judge_profiles
from tests.support.cfmf import AFFILIATE_ID, Weekend, random_weekend, stable_id
from tests.support.stable_random import StableRandom

from .recorded_outcomes import SMALL_WEEKEND_MAX_PEOPLE, SMALL_WEEKENDS, WEEKEND_DIGESTS


def outcome_of(weekend: Weekend, seed: int) -> dict[str, list]:
    """Run the athlete pass, then the judge pass over its result, as the admin page does."""
    rng = StableRandom(seed)
    heats = to_heat_slots(sorted(weekend.heats, key=lambda heat: heat.start_time))
    heat_numbers = {heat.id: number for number, heat in enumerate(heats)}
    names = {athlete.crossfit_id: athlete.name for athlete in weekend.athletes}
    preferences = sorted(weekend.preferences, key=lambda row: (row.crossfit_id, row.preference_nbr))
    existing = to_existing_assignments(weekend.assignments)

    plan = assign_athletes(
        heats=heats,
        athletes=organize_athlete_preferences(
            (row.crossfit_id, names[row.crossfit_id], row.preference_nbr, row.preference) for row in preferences
        ),
        preferred_start_times={row.crossfit_id: row.start_time for row in weekend.preferred_athletes},
        preferred_judge_ids={judge.crossfit_id for judge in weekend.judges if judge.preferred},
        existing=existing,
        rng=rng,
    )

    rows = existing + [
        ExistingAssignment(stable_id("new", placement.crossfit_id), placement.heat.id, placement.crossfit_id, None)
        for placement in plan.placements
    ]
    availability: dict = {}
    for answer in weekend.availability:
        availability.setdefault(answer.judge_id, {})[answer.time_slot] = answer.available
    judged = assign_judges(
        heats=heats,
        judges=to_judge_profiles(judge for judge in weekend.judges if judge.affiliate_id == AFFILIATE_ID),
        existing=rows,
        availability=availability,
        rng=rng,
    )

    row_numbers = {row.id: number for number, row in enumerate(rows)}
    return {
        "athletes": [(p.crossfit_id, heat_numbers[p.heat.id], p.preference_nbr) for p in plan.placements],
        "skipped": [skipped.crossfit_id for skipped in plan.skipped],
        "judges": [(row_numbers[p.assignment_id], p.judge.crossfit_id) for p in judged],
    }


@pytest.mark.parametrize("seed", SMALL_WEEKENDS)
def test_small_weekend_matches_the_original(seed: int) -> None:
    assert outcome_of(random_weekend(seed, SMALL_WEEKEND_MAX_PEOPLE), seed) == SMALL_WEEKENDS[seed]


@pytest.mark.parametrize("seed", WEEKEND_DIGESTS)
def test_full_weekend_matches_the_original(seed: int) -> None:
    outcome = json.dumps(outcome_of(random_weekend(seed), seed), separators=(",", ":"), sort_keys=True)

    assert hashlib.sha256(outcome.encode()).hexdigest()[:16] == WEEKEND_DIGESTS[seed]
