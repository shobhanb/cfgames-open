"""The judge pass: find a judge for every athlete who does not have one yet."""

import random
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from uuid import UUID

from .data import ExistingAssignment, HeatSlot, JudgeProfile
from .judge_eligibility import can_judge_be_assigned, has_back_to_back_assignment, is_judge_available
from .time_slots import get_time_slot_for_heat


@dataclass(frozen=True, slots=True)
class JudgePlacement:
    assignment_id: UUID
    judge: JudgeProfile
    # How many heats the judge has in this event, including this one.
    judge_total: int


class JudgeSchedule:
    """Where each judge competes and judges, including the slots filled so far in this pass."""

    def __init__(
        self,
        heats: Sequence[HeatSlot],
        judges: Iterable[JudgeProfile],
        existing: Iterable[ExistingAssignment],
    ) -> None:
        heats_by_id = {heat.id: heat for heat in heats}
        self._heat_positions = {heat.id: position for position, heat in enumerate(heats)}
        self._competing: dict[int, list[HeatSlot]] = {judge.crossfit_id: [] for judge in judges}
        self._judging: dict[int, list[HeatSlot]] = {crossfit_id: [] for crossfit_id in self._competing}
        for row in existing:
            if row.athlete_crossfit_id and row.athlete_crossfit_id in self._competing:
                self._competing[row.athlete_crossfit_id].append(heats_by_id[row.heat_id])
            # Rows can name someone who has since been removed from the judges list. They keep the
            # heat but cannot be given another one, so there is nothing to track.
            if row.judge_crossfit_id and row.judge_crossfit_id in self._judging:
                self._judging[row.judge_crossfit_id].append(heats_by_id[row.heat_id])

    def can_take(self, judge: JudgeProfile, heat: HeatSlot) -> bool:
        judging = self._judging[judge.crossfit_id]
        return (
            heat not in judging
            and can_judge_be_assigned(heat, self._competing[judge.crossfit_id], self._heat_positions)
            and not has_back_to_back_assignment(heat, judging)
        )

    def total(self, judge: JudgeProfile) -> int:
        return len(self._judging[judge.crossfit_id])

    def add(self, judge: JudgeProfile, heat: HeatSlot) -> None:
        self._judging[judge.crossfit_id].append(heat)


def assign_judges(
    heats: Sequence[HeatSlot],
    judges: Sequence[JudgeProfile],
    existing: Sequence[ExistingAssignment],
    availability: Mapping[UUID, Mapping[str, bool]],
    rng: random.Random,
) -> list[JudgePlacement]:
    """Decide a judge for each row that has an athlete and no judge, in row order.

    Rows that already have a judge are not changed. A row is left without a judge when nobody
    may take its heat. heats must be in start-time order. availability maps judge ID to time
    slot to answer.
    """
    heats_by_id = {heat.id: heat for heat in heats}
    schedule = JudgeSchedule(heats, judges, existing)
    placements: list[JudgePlacement] = []

    for row in existing:
        if row.athlete_crossfit_id is None or row.judge_crossfit_id is not None:
            continue
        heat = heats_by_id[row.heat_id]
        time_slot = get_time_slot_for_heat(heat.start_time)
        candidates = [
            judge
            for judge in judges
            if schedule.can_take(judge, heat) and is_judge_available(judge.id, time_slot, availability)
        ]
        if not candidates:
            continue
        judge = choose_judge(candidates, schedule, rng)
        schedule.add(judge, heat)
        placements.append(JudgePlacement(row.id, judge, schedule.total(judge)))

    return placements


def choose_judge(candidates: Sequence[JudgeProfile], schedule: JudgeSchedule, rng: random.Random) -> JudgeProfile:
    """Pick at random among the candidates with the fewest heats, taking preferred judges first."""
    pool = [judge for judge in candidates if judge.preferred] or candidates
    fewest = min(schedule.total(judge) for judge in pool)
    return rng.choice([judge for judge in pool if schedule.total(judge) == fewest])
