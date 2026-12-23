"""Whether one judge may take one heat."""

from collections.abc import Iterable, Mapping
from uuid import UUID

from .data import HeatSlot

# Shortest time between a judge's own heat and a heat they judge.
JUDGE_BUFFER_MINUTES = 40
# Shortest time between two heats the same person judges.
MIN_JUDGE_GAP_MINUTES = 40


def can_judge_be_assigned(
    heat: HeatSlot,
    competing_in: Iterable[HeatSlot],
    heat_positions: Mapping[UUID, int],
) -> bool:
    """Return whether a heat is far enough from the heats the judge is competing in.

    It must be at least JUDGE_BUFFER_MINUTES away, and it must not be the event's next or
    previous heat however long the gap is. heat_positions numbers the event's heats in
    start-time order.
    """
    for own_heat in competing_in:
        if _minutes_between(heat, own_heat) < JUDGE_BUFFER_MINUTES:
            return False
        if abs(heat_positions[heat.id] - heat_positions[own_heat.id]) == 1:
            return False
    return True


def has_back_to_back_assignment(heat: HeatSlot, judging: Iterable[HeatSlot]) -> bool:
    """Return whether a heat is within MIN_JUDGE_GAP_MINUTES of one the judge already has."""
    return any(_minutes_between(heat, other_heat) < MIN_JUDGE_GAP_MINUTES for other_heat in judging)


def is_judge_available(
    judge_id: UUID,
    time_slot: str,
    availability: Mapping[UUID, Mapping[str, bool]],
) -> bool:
    """Return whether a judge can work in a time slot. No answer counts as available."""
    return availability.get(judge_id, {}).get(time_slot, True)


def _minutes_between(first: HeatSlot, second: HeatSlot) -> float:
    return abs((first.start_time - second.start_time).total_seconds() / 60)
