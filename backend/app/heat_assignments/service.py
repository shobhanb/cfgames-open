"""Event-wide heat assignment: load the event's rows, apply the rules, save the result.

The rules themselves are in rules/. Edits to a single assignment are in crud.py.
"""

import logging
import random
from collections.abc import Iterable
from dataclasses import asdict
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.athlete.models import Athlete
from app.athlete_prefs.models import AthleteTimePref
from app.exceptions import not_found_exception
from app.firebase_auth.models import FirebaseUser
from app.heats.models import Heats
from app.judge_availability.models import JudgeAvailability
from app.judges.models import Judges
from app.preferred_athletes.models import PreferredAthletes

from .models import HeatAssignments
from .rules.athlete_assignment import AthleteAssignmentPlan, assign_athletes
from .rules.athlete_preferences import organize_athlete_preferences
from .rules.data import AthletePreferences, ExistingAssignment, HeatSlot, JudgeProfile
from .rules.judge_assignment import assign_judges

log = logging.getLogger("uvicorn.error")


async def assign_athletes_randomly(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """Assign athletes to heats based on their time preferences.

    See rules/athlete_assignment.py for the order athletes are placed in. Tests pass rng to
    make the outcome repeatable.
    """
    heats = await _load_heats_or_raise(db_session, affiliate_id, year, ordinal)
    athletes = await _load_athlete_preferences(db_session, affiliate_id, year)
    preferred_athletes = (await db_session.execute(select(PreferredAthletes))).scalars().all()
    judges = (await db_session.execute(select(Judges))).scalars().all()
    existing = await _load_assignments(db_session, affiliate_id, year, ordinal)

    preferred_start_times = {preferred.crossfit_id: preferred.start_time for preferred in preferred_athletes}
    plan = assign_athletes(
        heats=to_heat_slots(heats),
        athletes=athletes,
        preferred_start_times=preferred_start_times,
        preferred_judge_ids={judge.crossfit_id for judge in judges if judge.preferred},
        existing=to_existing_assignments(existing),
        rng=rng or random.Random(),
    )
    _log_athlete_plan(plan, preferred_start_times)

    # Saved in plan order: lists without an ORDER BY show athletes in the order they were inserted.
    for placement in plan.placements:
        db_session.add(
            HeatAssignments(
                heat_id=placement.heat.id,
                athlete_crossfit_id=placement.crossfit_id,
                athlete_name=placement.athlete_name,
                judge_crossfit_id=None,
                judge_name=None,
                preference_nbr=placement.preference_nbr,
            ),
        )
    await db_session.flush()

    return {
        "heats_processed": len(heats),
        "athletes_assigned": len(plan.placements),
        "skipped_athletes": [asdict(skipped) for skipped in plan.skipped],
    }


async def assign_judges_randomly(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """Assign a judge to every athlete assignment that does not have one yet.

    See rules/judge_assignment.py for how a judge is chosen. Tests pass rng to make the outcome
    repeatable.
    """
    heats = await _load_heats_or_raise(db_session, affiliate_id, year, ordinal)
    judges_result = await db_session.execute(select(Judges).where(Judges.affiliate_id == affiliate_id))
    judges = judges_result.scalars().all()
    existing = await _load_assignments(db_session, affiliate_id, year, ordinal)
    availability = await _load_judge_availability(db_session)

    placements = assign_judges(
        heats=to_heat_slots(heats),
        judges=to_judge_profiles(judges),
        existing=to_existing_assignments(existing),
        availability=availability,
        rng=rng or random.Random(),
    )

    assignments_by_id = {assignment.id: assignment for assignment in existing}
    for placement in placements:
        assignment = assignments_by_id[placement.assignment_id]
        assignment.judge_crossfit_id = placement.judge.crossfit_id
        assignment.judge_name = placement.judge.name
        log.info(
            "Assigned judge %s to heat %s for athlete %s (total assignments: %d)",
            placement.judge.name,
            assignment.heat_id,
            assignment.athlete_name,
            placement.judge_total,
        )
    await db_session.flush()

    return {
        "heats_processed": len(heats),
        "judges_assigned": len(placements),
    }


async def delete_heat_assignments_by_criteria(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> dict[str, Any]:
    """Delete all heat assignments for heats matching affiliate_id, year, and ordinal."""
    return await _delete_assignments(db_session, affiliate_id, year, ordinal, unlocked_only=False)


async def delete_unlocked_heat_assignments(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> dict[str, Any]:
    """Delete unlocked heat assignments for heats matching affiliate_id, year, and ordinal."""
    return await _delete_assignments(db_session, affiliate_id, year, ordinal, unlocked_only=True)


async def get_db_heat_attendance(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> list[dict[str, Any]]:
    """Get heat attendance summary for heats matching affiliate_id, year, and ordinal."""
    stmt = (
        select(HeatAssignments.athlete_name, HeatAssignments.athlete_crossfit_id, Heats.start_time, FirebaseUser.email)
        .join_from(
            HeatAssignments,
            Heats,
            HeatAssignments.heat_id == Heats.id,
        )
        .join_from(
            HeatAssignments,
            FirebaseUser,
            HeatAssignments.athlete_crossfit_id == FirebaseUser.crossfit_id,
            isouter=True,
        )
        .where(
            (Heats.affiliate_id == affiliate_id) & (Heats.year == year) & (Heats.ordinal == ordinal),
        )
    )
    result = await db_session.execute(stmt)
    attendance = result.mappings().all()

    return [dict(row) for row in attendance]


def to_heat_slots(heats: Iterable[Heats]) -> list[HeatSlot]:
    return [HeatSlot(heat.id, heat.short_name, heat.start_time, heat.max_athletes) for heat in heats]


def to_judge_profiles(judges: Iterable[Judges]) -> list[JudgeProfile]:
    return [JudgeProfile(judge.id, judge.crossfit_id, judge.name, judge.preferred) for judge in judges]


def to_existing_assignments(assignments: Iterable[HeatAssignments]) -> list[ExistingAssignment]:
    return [
        ExistingAssignment(
            assignment.id, assignment.heat_id, assignment.athlete_crossfit_id, assignment.judge_crossfit_id
        )
        for assignment in assignments
    ]


async def _load_heats(db_session: AsyncSession, affiliate_id: int, year: int, ordinal: int) -> list[Heats]:
    """Load the event's heats in start-time order."""
    stmt = (
        select(Heats)
        .where(
            (Heats.affiliate_id == affiliate_id) & (Heats.year == year) & (Heats.ordinal == ordinal),
        )
        .order_by(Heats.start_time)
    )
    result = await db_session.execute(stmt)
    return list(result.scalars().all())


async def _load_heats_or_raise(db_session: AsyncSession, affiliate_id: int, year: int, ordinal: int) -> list[Heats]:
    heats = await _load_heats(db_session, affiliate_id, year, ordinal)
    if not heats:
        msg = f"No heats found for affiliate_id={affiliate_id}, year={year}, ordinal={ordinal}"
        raise not_found_exception(msg)
    return heats


async def _load_assignments(
    db_session: AsyncSession, affiliate_id: int, year: int, ordinal: int
) -> list[HeatAssignments]:
    stmt = (
        select(HeatAssignments)
        .join(Heats, HeatAssignments.heat_id == Heats.id)
        .where(
            (Heats.affiliate_id == affiliate_id) & (Heats.year == year) & (Heats.ordinal == ordinal),
        )
    )
    result = await db_session.execute(stmt)
    return list(result.scalars().all())


async def _load_athlete_preferences(
    db_session: AsyncSession, affiliate_id: int, year: int
) -> dict[int, AthletePreferences]:
    stmt = (
        select(Athlete.crossfit_id, Athlete.name, AthleteTimePref.preference_nbr, AthleteTimePref.preference)
        .join(AthleteTimePref, Athlete.crossfit_id == AthleteTimePref.crossfit_id)
        .where((Athlete.affiliate_id == affiliate_id) & (Athlete.year == year))
        .order_by(Athlete.crossfit_id, AthleteTimePref.preference_nbr)
    )
    result = await db_session.execute(stmt)
    return organize_athlete_preferences(result.all())


async def _load_judge_availability(db_session: AsyncSession) -> dict[UUID, dict[str, bool]]:
    """Load every judge's answers as judge ID -> time slot -> available."""
    result = await db_session.execute(select(JudgeAvailability))
    availability: dict[UUID, dict[str, bool]] = {}
    for answer in result.scalars().all():
        availability.setdefault(answer.judge_id, {})[answer.time_slot] = answer.available
    return availability


async def _delete_assignments(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
    *,
    unlocked_only: bool,
) -> dict[str, Any]:
    heats = await _load_heats(db_session, affiliate_id, year, ordinal)
    if not heats:
        return {
            "deleted_count": 0,
            "heats_found": 0,
            "message": f"No heats found for affiliate_id={affiliate_id}, year={year}, ordinal={ordinal}",
        }

    stmt = select(HeatAssignments).where(HeatAssignments.heat_id.in_([heat.id for heat in heats]))
    if unlocked_only:
        stmt = stmt.where(HeatAssignments.is_locked.is_(False))
    assignments = (await db_session.execute(stmt)).scalars().all()

    for assignment in assignments:
        await assignment.delete(async_session=db_session)
    await db_session.flush()

    description = "unlocked heat assignments" if unlocked_only else "heat assignments"
    return {
        "deleted_count": len(assignments),
        "heats_found": len(heats),
        "message": f"Deleted {len(assignments)} {description} from {len(heats)} heats",
    }


def _log_athlete_plan(plan: AthleteAssignmentPlan, preferred_start_times: dict[int, str]) -> None:
    for placement in plan.placements:
        if placement.matched_start_time is not None:
            log.info(
                "Assigning preferred athlete %s to heat %s at %s (matched start_time: %s)",
                placement.athlete_name,
                placement.heat.short_name,
                placement.heat.start_time,
                placement.matched_start_time,
            )
        else:
            log.info(
                "Assigning athlete %s to heat %s at %s with preference %s",
                placement.athlete_name,
                placement.heat.short_name,
                placement.heat.start_time,
                placement.preference_nbr - 1,
            )
    for athlete in plan.unmatched_preferred:
        log.warning(
            "No matching heat found for preferred athlete %s with start_time %s",
            athlete.name,
            preferred_start_times[athlete.crossfit_id],
        )
