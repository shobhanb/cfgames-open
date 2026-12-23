"""Reading and editing individual heat assignments."""

from typing import Any
from uuid import UUID

from sqlalchemy import literal_column, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.athlete.models import Athlete
from app.exceptions import not_found_exception
from app.firebase_auth.dependencies import AdminScope
from app.heats.models import Heats
from app.judges.models import Judges

from .models import HeatAssignments
from .schemas import HeatAssignmentCreate, HeatAssignmentUpdate


def _to_dict(assignment: HeatAssignments) -> dict[str, Any]:
    return {
        "id": assignment.id,
        "heat_id": assignment.heat_id,
        "athlete_crossfit_id": assignment.athlete_crossfit_id,
        "athlete_name": assignment.athlete_name,
        "judge_crossfit_id": assignment.judge_crossfit_id,
        "judge_name": assignment.judge_name,
        "preference_nbr": assignment.preference_nbr,
        "is_locked": assignment.is_locked,
        "is_published": assignment.is_published,
    }


async def get_visible_heat_assignments(
    db_session: AsyncSession,
    admin: AdminScope | None,
    heat_id: UUID | None = None,
    assignment_id: UUID | None = None,
) -> list[dict[str, Any]]:
    """Get published heat assignments, and for an admin also the unpublished ones of their gym."""
    # Insertion order, which is the order the heat pages list people in.
    stmt = select(HeatAssignments).order_by(literal_column("heat_assignments.rowid"))

    if heat_id:
        stmt = stmt.where(HeatAssignments.heat_id == heat_id)
    if assignment_id:
        stmt = stmt.where(HeatAssignments.id == assignment_id)
    if admin is None:
        stmt = stmt.where(HeatAssignments.is_published.is_(True))
    elif not admin.is_super_admin:
        own_heats = select(Heats.id).where(Heats.affiliate_id == admin.affiliate_id)
        stmt = stmt.where(HeatAssignments.is_published.is_(True) | HeatAssignments.heat_id.in_(own_heats))

    result = await db_session.execute(stmt)
    return [_to_dict(assignment) for assignment in result.scalars().all()]


async def get_heat_assignment(
    db_session: AsyncSession,
    assignment_id: UUID,
) -> dict[str, Any]:
    """Get a heat assignment by ID with athlete and judge details."""
    assignment = await HeatAssignments.find(async_session=db_session, id=assignment_id)

    if not assignment:
        msg = "Heat assignment not found"
        raise not_found_exception(msg)

    return _to_dict(assignment)


async def get_my_db_heat_assignments_judge(
    db_session: AsyncSession,
    crossfit_id: int,
    year: int,
    ordinal: int,
) -> list[dict[str, Any]]:
    """Get heat assignments for a judge by their crossfit_id and ordinal."""
    stmt = (
        select(HeatAssignments)
        .join(Heats, HeatAssignments.heat_id == Heats.id)
        .where(
            HeatAssignments.judge_crossfit_id == crossfit_id,
            Heats.ordinal == ordinal,
            Heats.year == year,
            HeatAssignments.is_published.is_(True),
        )
    )

    result = await db_session.execute(stmt)
    assignments = result.scalars().all()

    if not assignments:
        msg = "Judge Heat assignment not found for the authenticated user"
        raise not_found_exception(msg)

    return [_to_dict(assignment) for assignment in assignments]


async def get_my_db_heat_assignment_athlete(
    db_session: AsyncSession,
    crossfit_id: int,
    year: int,
    ordinal: int,
) -> dict[str, Any]:
    """Get heat assignment for an athlete by their crossfit_id and ordinal."""
    stmt = (
        select(HeatAssignments)
        .join(Heats, HeatAssignments.heat_id == Heats.id)
        .where(
            HeatAssignments.athlete_crossfit_id == crossfit_id,
            Heats.ordinal == ordinal,
            Heats.year == year,
            HeatAssignments.is_published.is_(True),
        )
    )

    result = await db_session.execute(stmt)
    assignment = result.scalar_one_or_none()

    if not assignment:
        msg = "Heat assignment not found for the authenticated athlete"
        raise not_found_exception(msg)

    return _to_dict(assignment)


async def create_heat_assignment(
    db_session: AsyncSession,
    assignment_data: HeatAssignmentCreate,
) -> dict[str, Any]:
    """Create a new heat assignment."""
    athlete_name = assignment_data.athlete_name
    judge_name = assignment_data.judge_name

    # Get athlete name if not provided
    if assignment_data.athlete_crossfit_id and not athlete_name:
        athlete = await Athlete.find(async_session=db_session, crossfit_id=assignment_data.athlete_crossfit_id)
        if athlete:
            athlete_name = athlete.name

    # Get judge name if not provided
    if assignment_data.judge_crossfit_id and not judge_name:
        judge = await Judges.find(async_session=db_session, crossfit_id=assignment_data.judge_crossfit_id)
        if judge:
            judge_name = judge.name

    new_assignment = HeatAssignments(
        heat_id=assignment_data.heat_id,
        athlete_crossfit_id=assignment_data.athlete_crossfit_id,
        athlete_name=athlete_name,
        judge_crossfit_id=assignment_data.judge_crossfit_id,
        judge_name=judge_name,
        preference_nbr=assignment_data.preference_nbr,
        is_locked=assignment_data.is_locked if assignment_data.is_locked is not None else False,
        is_published=assignment_data.is_published if assignment_data.is_published is not None else False,
    )
    db_session.add(new_assignment)
    await db_session.flush()
    await db_session.refresh(new_assignment)

    return await get_heat_assignment(db_session=db_session, assignment_id=new_assignment.id)


async def update_heat_assignment(
    db_session: AsyncSession,
    assignment_id: UUID,
    assignment_data: HeatAssignmentUpdate,
) -> dict[str, Any]:
    """Update an existing heat assignment."""
    assignment = await HeatAssignments.find_or_raise(async_session=db_session, id=assignment_id)

    if assignment_data.heat_id is not None:
        assignment.heat_id = assignment_data.heat_id

    if assignment_data.athlete_crossfit_id is not None:
        assignment.athlete_crossfit_id = assignment_data.athlete_crossfit_id
        # Update athlete_name when athlete_crossfit_id changes
        if assignment_data.athlete_name:
            assignment.athlete_name = assignment_data.athlete_name
        elif assignment_data.athlete_crossfit_id:
            athlete = await Athlete.find(async_session=db_session, crossfit_id=assignment_data.athlete_crossfit_id)
            if athlete:
                assignment.athlete_name = athlete.name
        else:
            assignment.athlete_name = None
    elif assignment_data.athlete_name is not None:
        assignment.athlete_name = assignment_data.athlete_name

    if assignment_data.judge_crossfit_id is not None:
        assignment.judge_crossfit_id = assignment_data.judge_crossfit_id
        # Update judge_name when judge_crossfit_id changes
        if assignment_data.judge_name:
            assignment.judge_name = assignment_data.judge_name
        elif assignment_data.judge_crossfit_id:
            judge = await Judges.find(async_session=db_session, crossfit_id=assignment_data.judge_crossfit_id)
            if judge:
                assignment.judge_name = judge.name
        else:
            assignment.judge_name = None
    elif assignment_data.judge_name is not None:
        assignment.judge_name = assignment_data.judge_name

    if assignment_data.preference_nbr is not None:
        assignment.preference_nbr = assignment_data.preference_nbr

    if assignment_data.is_locked is not None:
        assignment.is_locked = assignment_data.is_locked

    if assignment_data.is_published is not None:
        assignment.is_published = assignment_data.is_published

    db_session.add(assignment)
    await db_session.flush()
    await db_session.refresh(assignment)

    return await get_heat_assignment(db_session=db_session, assignment_id=assignment.id)


async def delete_heat_assignment(
    db_session: AsyncSession,
    assignment_id: UUID,
) -> None:
    """Delete a heat assignment."""
    assignment = await HeatAssignments.find_or_raise(async_session=db_session, id=assignment_id)
    await assignment.delete(async_session=db_session)


async def clear_athlete_from_assignment(
    db_session: AsyncSession,
    assignment_id: UUID,
) -> dict[str, Any]:
    """Clear athlete fields from a heat assignment."""
    assignment = await HeatAssignments.find_or_raise(async_session=db_session, id=assignment_id)

    assignment.athlete_crossfit_id = None
    assignment.athlete_name = None
    assignment.preference_nbr = None

    db_session.add(assignment)
    await db_session.flush()
    await db_session.refresh(assignment)

    return await get_heat_assignment(db_session=db_session, assignment_id=assignment.id)


async def clear_judge_from_assignment(
    db_session: AsyncSession,
    assignment_id: UUID,
) -> dict[str, Any]:
    """Clear judge fields from a heat assignment."""
    assignment = await HeatAssignments.find_or_raise(async_session=db_session, id=assignment_id)

    assignment.judge_crossfit_id = None
    assignment.judge_name = None

    db_session.add(assignment)
    await db_session.flush()
    await db_session.refresh(assignment)

    return await get_heat_assignment(db_session=db_session, assignment_id=assignment.id)
