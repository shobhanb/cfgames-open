import random
from collections import Counter
from collections.abc import Mapping, Sequence
from uuid import UUID

import pytest

from app.heat_assignments.rules.data import ExistingAssignment, HeatSlot, JudgeProfile
from app.heat_assignments.rules.judge_assignment import assign_judges
from app.heat_assignments.rules.judge_eligibility import (
    JUDGE_BUFFER_MINUTES,
    MIN_JUDGE_GAP_MINUTES,
    can_judge_be_assigned,
    has_back_to_back_assignment,
    is_judge_available,
)
from tests.support.stable_random import StableRandom

from .builders import NoShuffle, heat, judge, row

FRI_1730 = heat("Fri PM", "17:30")
FRI_1800 = heat("Fri PM", "18:00")
FRI_1830 = heat("Fri PM", "18:30")
FRI_1900 = heat("Fri PM", "19:00")
SAT_0600 = heat("Sat AM", "06:00")
SAT_0630 = heat("Sat AM", "06:30")


def judges_for(
    heats: Sequence[HeatSlot],
    judges: Sequence[JudgeProfile],
    existing: Sequence[ExistingAssignment],
    availability: Mapping[UUID, Mapping[str, bool]] | None = None,
    rng: random.Random | None = None,
) -> dict[UUID, int]:
    """Return the judge chosen for each row that got one."""
    placements = assign_judges(heats, judges, existing, availability or {}, rng or NoShuffle())
    return {placement.assignment_id: placement.judge.crossfit_id for placement in placements}


def positions(*heats: HeatSlot) -> dict[UUID, int]:
    return {in_heat.id: position for position, in_heat in enumerate(heats)}


# The judge's own heat


def test_judge_limits_are_forty_minutes() -> None:
    assert (JUDGE_BUFFER_MINUTES, MIN_JUDGE_GAP_MINUTES) == (40, 40)


@pytest.mark.parametrize(("time", "allowed"), [("18:30", False), ("18:39", False), ("18:40", True), ("17:20", True)])
def test_judge_needs_forty_minutes_around_their_own_heat(time: str, allowed: bool) -> None:
    own = heat("Fri PM", "18:00")
    target = heat("Fri PM", time)
    # Other heats sit between the two, so only the time matters.
    order = {own.id: 5, target.id: 9}

    assert can_judge_be_assigned(target, [own], order) is allowed


def test_judge_cannot_take_the_heat_next_to_their_own_even_after_a_long_break() -> None:
    order = positions(FRI_1730, FRI_1900, SAT_0600, SAT_0630)

    # Friday's last heat and Saturday's first are eleven hours apart but still neighbours.
    assert not can_judge_be_assigned(SAT_0600, [FRI_1900], order)
    assert not can_judge_be_assigned(FRI_1900, [SAT_0600], order)
    assert can_judge_be_assigned(SAT_0630, [FRI_1900], order)


def test_judge_who_is_not_competing_has_no_buffer() -> None:
    assert can_judge_be_assigned(FRI_1730, [], positions(FRI_1730))


# Gaps between judging


@pytest.mark.parametrize(("time", "too_close"), [("18:00", True), ("18:39", True), ("18:40", False), ("17:20", False)])
def test_judge_needs_forty_minutes_between_heats_they_judge(time: str, too_close: bool) -> None:
    assert has_back_to_back_assignment(heat("Fri PM", time), [heat("Fri PM", "18:00")]) is too_close


def test_judge_with_no_heats_is_never_back_to_back() -> None:
    assert not has_back_to_back_assignment(FRI_1730, [])


# Availability


def test_judge_is_available_unless_they_said_no() -> None:
    answers = {judge(1).id: {"Fri 5PM": False, "Fri 6PM": True}}

    assert not is_judge_available(judge(1).id, "Fri 5PM", answers)
    assert is_judge_available(judge(1).id, "Fri 6PM", answers)
    assert is_judge_available(judge(1).id, "Sat 6AM", answers)
    assert is_judge_available(judge(2).id, "Fri 5PM", answers)


def test_unavailable_judge_is_passed_over() -> None:
    chosen = judges_for(
        [FRI_1730],
        [judge(50, preferred=True), judge(51)],
        [row(FRI_1730, 1)],
        availability={judge(50).id: {"Fri 5PM": False}},
    )

    assert list(chosen.values()) == [51]


# Choosing between judges


def test_preferred_judge_is_chosen_even_with_more_heats() -> None:
    chosen = judges_for(
        [FRI_1730, FRI_1830, SAT_0600],
        [judge(50), judge(51, preferred=True)],
        [row(FRI_1730, 1, 51), row(FRI_1830, 2, 51), row(SAT_0600, 3)],
    )

    assert list(chosen.values()) == [51]


def test_other_judges_are_used_when_no_preferred_judge_is_free() -> None:
    chosen = judges_for(
        [FRI_1730, FRI_1800],
        [judge(50), judge(51, preferred=True)],
        [row(FRI_1730, 1, 51), row(FRI_1800, 2)],
    )

    assert list(chosen.values()) == [50]


@pytest.mark.parametrize("preferred", [True, False])
def test_heats_are_shared_evenly(preferred: bool) -> None:
    heats = [heat("Sat AM", time) for time in ("06:00", "07:00", "08:00", "09:00", "10:00", "11:00")]
    gym_judges = [judge(n, preferred=preferred) for n in (50, 51, 52)]

    for seed in range(20):
        chosen = judges_for(heats, gym_judges, [row(h, n) for n, h in enumerate(heats, 1)], rng=StableRandom(seed))
        assert Counter(chosen.values()) == {50: 2, 51: 2, 52: 2}


def test_heats_judged_before_this_pass_count_towards_the_share() -> None:
    chosen = judges_for(
        [FRI_1730, SAT_0600],
        [judge(50), judge(51)],
        [row(FRI_1730, 1, 50), row(SAT_0600, 2)],
    )

    assert list(chosen.values()) == [51]


def test_ties_are_broken_at_random() -> None:
    winners = {
        judge_id
        for seed in range(50)
        for judge_id in judges_for(
            [FRI_1730], [judge(n) for n in (50, 51, 52)], [row(FRI_1730, 1)], rng=StableRandom(seed)
        ).values()
    }

    assert winners == {50, 51, 52}


# Which rows get a judge


def test_only_athletes_without_a_judge_get_one() -> None:
    needs_a_judge = row(SAT_0600, 3)
    chosen = judges_for(
        [FRI_1730, SAT_0600],
        [judge(50), judge(51)],
        [row(FRI_1730, 1, 50), row(FRI_1730, None), row(FRI_1730, None, 51), needs_a_judge],
    )

    assert list(chosen) == [needs_a_judge.id]


def test_judge_is_not_given_two_athletes_in_one_heat_or_the_next() -> None:
    rows = [row(FRI_1730, 1), row(FRI_1730, 2), row(FRI_1800, 3), row(FRI_1830, 4)]
    chosen = judges_for([FRI_1730, FRI_1800, FRI_1830], [judge(50)], rows)

    # Half-hour heats: the only judge can take 5:30 and 6:30.
    assert chosen == {rows[0].id: 50, rows[3].id: 50}


def test_judge_does_not_judge_their_own_heat_or_its_neighbours() -> None:
    rows = [row(FRI_1730, 1), row(FRI_1800, 50), row(FRI_1830, 2), row(FRI_1900, 3)]
    chosen = judges_for([FRI_1730, FRI_1800, FRI_1830, FRI_1900], [judge(50)], rows)

    assert chosen == {rows[3].id: 50}


# Not enough to work with


def test_rows_are_left_open_when_there_are_not_enough_judges() -> None:
    rows = [row(FRI_1730, n) for n in range(1, 5)]
    chosen = judges_for([FRI_1730], [judge(50), judge(51)], rows)

    assert chosen == {rows[0].id: 50, rows[1].id: 51}


def test_no_judges_or_no_rows_gives_nothing() -> None:
    assert judges_for([FRI_1730], [], [row(FRI_1730, 1)]) == {}
    assert judges_for([FRI_1730], [judge(50)], []) == {}
    assert judges_for([], [judge(50)], []) == {}


def test_rows_naming_a_deleted_judge_do_not_stop_the_pass() -> None:
    """Judge 99 was removed from the judges list after being given a heat.

    The original code raised KeyError here, so no judge could be assigned for the whole event.
    """
    needs_a_judge = row(FRI_1730, 2)
    chosen = judges_for([FRI_1730], [judge(50)], [row(FRI_1730, 1, 99), needs_a_judge])

    assert chosen == {needs_a_judge.id: 50}
