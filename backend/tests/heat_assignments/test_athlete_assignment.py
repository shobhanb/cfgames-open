import random
from collections.abc import Collection, Mapping, Sequence

from app.heat_assignments.rules.athlete_assignment import AthleteAssignmentPlan, assign_athletes
from app.heat_assignments.rules.athlete_preferences import SkippedAthlete, organize_athlete_preferences
from app.heat_assignments.rules.data import AthletePreferences, ExistingAssignment, HeatSlot, TimePreference
from tests.support.stable_random import StableRandom

from .builders import NoShuffle, athlete, heat, row

FRI_1730 = heat("Fri PM", "17:30")
FRI_1800 = heat("Fri PM", "18:00")
SAT_0600 = heat("Sat AM", "06:00")
SAT_0630 = heat("Sat AM", "06:30")


def plan_for(
    heats: Sequence[HeatSlot],
    athletes: Sequence[AthletePreferences],
    *,
    preferred_start_times: Mapping[int, str] | None = None,
    preferred_judge_ids: Collection[int] = (),
    existing: Sequence[ExistingAssignment] = (),
    rng: random.Random | None = None,
) -> AthleteAssignmentPlan:
    return assign_athletes(
        heats=heats,
        athletes={person.crossfit_id: person for person in athletes},
        preferred_start_times=preferred_start_times or {},
        preferred_judge_ids=preferred_judge_ids,
        existing=existing,
        rng=rng or NoShuffle(),
    )


def placed(plan: AthleteAssignmentPlan) -> list[tuple[int, HeatSlot, int]]:
    return [(p.crossfit_id, p.heat, p.preference_nbr) for p in plan.placements]


# Preferences and capacity


def test_athlete_gets_the_earliest_heat_for_their_first_preference() -> None:
    plan = plan_for([FRI_1730, FRI_1800, SAT_0600], [athlete(1, "Fri PM", "Sat AM")])

    assert placed(plan) == [(1, FRI_1730, 1)]


def test_full_heats_push_athletes_to_the_next_heat_then_the_next_preference() -> None:
    heats = [heat("Fri PM", "17:30", 1), heat("Fri PM", "18:00", 1), SAT_0600]
    plan = plan_for(heats, [athlete(n, "Fri PM", "Sat AM") for n in (1, 2, 3)])

    assert placed(plan) == [(1, heats[0], 1), (2, heats[1], 1), (3, SAT_0600, 2)]


def test_athletes_already_in_a_heat_count_towards_its_limit() -> None:
    small = heat("Fri PM", "17:30", 2)
    plan = plan_for([small, FRI_1800], [athlete(3, "Fri PM")], existing=[row(small, 1), row(small, 2)])

    assert placed(plan) == [(3, FRI_1800, 1)]


def test_a_row_without_an_athlete_does_not_take_a_place() -> None:
    small = heat("Fri PM", "17:30", 1)
    plan = plan_for([small], [athlete(1, "Fri PM")], existing=[row(small, None, 50)])

    assert placed(plan) == [(1, small, 1)]


def test_heat_without_a_limit_takes_everyone() -> None:
    unlimited = heat("Fri PM", "17:30", None)
    plan = plan_for([unlimited, FRI_1800], [athlete(n, "Fri PM") for n in range(1, 31)])

    assert {placement.heat for placement in plan.placements} == {unlimited}
    assert len(plan.placements) == 30


def test_preferences_match_heat_names_in_any_case() -> None:
    assert placed(plan_for([FRI_1730], [athlete(1, "fri pm")])) == [(1, FRI_1730, 1)]


def test_preferences_are_used_in_number_order() -> None:
    person = AthletePreferences(1, "Athlete 1", (TimePreference(4, "Fri PM"), TimePreference(2, "Sat AM")))

    assert placed(plan_for([FRI_1730, SAT_0600], [person])) == [(1, SAT_0600, 3)]


# Availability


def test_athlete_whose_first_preference_is_na_is_skipped() -> None:
    plan = plan_for([FRI_1730], [athlete(1, "NA", "Fri PM"), athlete(2, "Fri PM")])

    assert placed(plan) == [(2, FRI_1730, 1)]
    assert plan.skipped == [SkippedAthlete(1, "Athlete 1", "Not available (NA at preference 0)")]


def test_na_lower_down_is_ignored_and_later_preferences_still_count() -> None:
    plan = plan_for([SAT_0600], [athlete(1, "Fri PM", "NA", "Sat AM")])

    assert placed(plan) == [(1, SAT_0600, 3)]
    assert plan.skipped == []


# Preferred athletes


def test_preferred_athlete_is_placed_at_their_requested_time() -> None:
    plan = plan_for(
        [FRI_1730, FRI_1800, SAT_0600],
        [athlete(1, "Sat AM")],
        preferred_start_times={1: "Fri 6PM"},
    )

    # The requested time wins over their ordinary preference and is recorded as preference 0.
    assert placed(plan) == [(1, FRI_1800, 0)]
    assert plan.placements[0].matched_start_time == "Fri 6PM"


def test_preferred_athlete_takes_a_nearby_heat_when_the_exact_one_is_full() -> None:
    heats = [heat("Sat AM", "06:00", 1), heat("Sat AM", "06:15", 1), heat("Sat AM", "06:30", 1)]
    plan = plan_for(
        heats,
        [athlete(1, "Fri PM"), athlete(2, "Fri PM"), athlete(3, "Fri PM")],
        preferred_start_times={1: "Sat 6AM", 2: "Sat 6AM", 3: "Sat 6AM"},
    )

    assert placed(plan) == [(1, heats[0], 0), (2, heats[1], 0)]
    assert [person.crossfit_id for person in plan.unmatched_preferred] == [3]


def test_preferred_athlete_without_a_matching_heat_does_not_fall_back_to_preferences() -> None:
    plan = plan_for([FRI_1730], [athlete(1, "Fri PM")], preferred_start_times={1: "Sun 8AM"})

    assert plan.placements == []
    assert [person.crossfit_id for person in plan.unmatched_preferred] == [1]


def test_preferred_athlete_without_a_requested_time_uses_preferences() -> None:
    plan = plan_for([FRI_1730], [athlete(1, "Fri PM")], preferred_start_times={1: ""})

    assert placed(plan) == [(1, FRI_1730, 1)]
    assert plan.unmatched_preferred == []


def test_unavailable_preferred_athlete_is_skipped() -> None:
    plan = plan_for([FRI_1730], [athlete(1, "NA")], preferred_start_times={1: "Fri 5:30PM"})

    assert plan.placements == []
    assert [skipped.crossfit_id for skipped in plan.skipped] == [1]


# Who goes first


def test_last_places_go_to_preferred_athletes_then_preferred_judges_then_the_rest() -> None:
    everyone = [athlete(n, "Fri PM") for n in (1, 2, 3)]
    for places, expected in ((1, [3]), (2, [3, 2]), (3, [3, 2, 1])):
        plan = plan_for(
            [heat("Fri PM", "17:30", places)],
            everyone,
            preferred_start_times={3: ""},
            preferred_judge_ids={2},
        )
        assert [placement.crossfit_id for placement in plan.placements] == expected


def test_the_rest_are_placed_in_random_order() -> None:
    one_place = [heat("Fri PM", "17:30", 1)]
    everyone = [athlete(n, "Fri PM") for n in range(1, 6)]

    winners = {plan_for(one_place, everyone, rng=StableRandom(seed)).placements[0].crossfit_id for seed in range(50)}

    assert winners == {1, 2, 3, 4, 5}


def test_the_same_seed_gives_the_same_plan() -> None:
    everyone = [athlete(n, "Fri PM", "Sat AM") for n in range(1, 41)]
    heats = [FRI_1730, FRI_1800, SAT_0600, SAT_0630]

    assert plan_for(heats, everyone, rng=random.Random(7)) == plan_for(heats, everyone, rng=random.Random(7))


# Existing assignments


def test_athlete_already_in_a_heat_is_not_placed_again() -> None:
    plan = plan_for(
        [FRI_1730, FRI_1800, SAT_0600],
        [athlete(1, "Fri PM"), athlete(2, "Fri PM"), athlete(3, "Fri PM")],
        preferred_start_times={1: "Fri 5:30PM"},
        preferred_judge_ids={2},
        existing=[row(SAT_0600, 1), row(SAT_0600, 2), row(SAT_0600, 3)],
    )

    assert plan.placements == []


def test_nobody_is_placed_twice() -> None:
    everyone = [athlete(n, "Fri PM", "Sat AM", "Fri PM") for n in range(1, 41)]
    plan = plan_for(
        [FRI_1730, FRI_1800, SAT_0600, SAT_0630],
        everyone,
        preferred_start_times={1: "Fri 6PM", 2: ""},
        preferred_judge_ids={1, 2, 3},
    )

    ids = [placement.crossfit_id for placement in plan.placements]
    assert sorted(ids) == list(range(1, 41))


# Not enough to work with


def test_athletes_who_do_not_fit_are_left_out() -> None:
    plan = plan_for([heat("Fri PM", "17:30", 1)], [athlete(1, "Fri PM"), athlete(2, "Fri PM"), athlete(3, "Sun AM")])

    assert [placement.crossfit_id for placement in plan.placements] == [1]
    assert plan.skipped == []


def test_no_athletes_gives_an_empty_plan() -> None:
    assert plan_for([FRI_1730], []) == AthleteAssignmentPlan([], [], [])


def test_no_heats_gives_an_empty_plan() -> None:
    plan = plan_for([], [athlete(1, "Fri PM"), athlete(2, "Fri PM")], preferred_start_times={2: "Fri 6PM"})

    assert plan.placements == []


# Reading preference rows


def test_preference_rows_are_grouped_by_athlete_in_row_order() -> None:
    rows = [(1, "Asha", 0, "Fri PM"), (1, "Asha", 1, "NA"), (2, "Ravi", 0, "Sat AM")]

    assert organize_athlete_preferences(rows) == {
        1: AthletePreferences(1, "Asha", (TimePreference(0, "Fri PM"), TimePreference(1, "NA"))),
        2: AthletePreferences(2, "Ravi", (TimePreference(0, "Sat AM"),)),
    }
