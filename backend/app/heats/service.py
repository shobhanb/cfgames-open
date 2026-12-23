import datetime as dt
from collections.abc import Sequence
from typing import Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.events.models import Events
from app.exceptions import conflict_exception
from app.heat_assignments.models import HeatAssignments
from app.heats_setup.models import HeatsSetup

from .generation import InvalidSetupError, SessionSetup, plan_heats
from .models import Heats
from .schemas import HeatsCreate, HeatsUpdate


async def get_heats_by_criteria(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> Sequence[Heats]:
    """Get all heats for a specific affiliate, year, and ordinal."""
    stmt = (
        select(Heats)
        .where((Heats.affiliate_id == affiliate_id) & (Heats.year == year) & (Heats.ordinal == ordinal))
        .order_by(Heats.start_time)
    )
    results = await db_session.execute(stmt)
    return results.scalars().unique().all()


async def get_heat(
    db_session: AsyncSession,
    start_time: dt.datetime,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> Heats | None:
    """Get a specific heat by its composite primary key."""
    return await Heats.find(
        async_session=db_session,
        relationships=[Heats.heat_assignments],
        start_time=start_time,
        affiliate_id=affiliate_id,
        year=year,
        ordinal=ordinal,
    )


async def create_heat(
    db_session: AsyncSession,
    heat_data: HeatsCreate,
) -> Heats:
    """Create a new heat."""
    new_heat = Heats(
        short_name=heat_data.short_name,
        start_time=heat_data.start_time,
        affiliate_id=heat_data.affiliate_id,
        year=heat_data.year,
        ordinal=heat_data.ordinal,
        max_athletes=heat_data.max_athletes,
    )
    db_session.add(new_heat)
    await db_session.flush()
    await db_session.refresh(new_heat)
    return new_heat


async def update_heat(
    db_session: AsyncSession,
    start_time: dt.datetime,
    affiliate_id: int,
    year: int,
    ordinal: int,
    heat_data: HeatsUpdate,
) -> Heats:
    """Update an existing heat."""
    heat = await Heats.find_or_raise(
        async_session=db_session,
        start_time=start_time,
        affiliate_id=affiliate_id,
        year=year,
        ordinal=ordinal,
    )
    await _refuse_if_locked(db_session, [heat.id], "Cannot update heat: heat has locked assignments")

    if heat_data.short_name is not None:
        heat.short_name = heat_data.short_name
    if heat_data.start_time is not None:
        heat.start_time = heat_data.start_time
    if heat_data.max_athletes is not None:
        heat.max_athletes = heat_data.max_athletes

    db_session.add(heat)
    await db_session.flush()
    await db_session.refresh(heat)
    return heat


async def delete_heat(
    db_session: AsyncSession,
    start_time: dt.datetime,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> None:
    """Delete a heat."""
    heat = await Heats.find_or_raise(
        async_session=db_session,
        start_time=start_time,
        affiliate_id=affiliate_id,
        year=year,
        ordinal=ordinal,
    )
    await _refuse_if_locked(db_session, [heat.id], "Cannot delete heat: heat has locked assignments")
    await heat.delete(async_session=db_session)


async def delete_heats_by_criteria(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> int:
    """Delete all heats matching the given criteria."""
    heats = await get_heats_by_criteria(db_session, affiliate_id, year, ordinal)
    await _refuse_if_locked(
        db_session, [heat.id for heat in heats], "Cannot delete heats: some heats have locked assignments"
    )

    for heat in heats:
        await db_session.delete(heat)
    await db_session.flush()
    return len(heats)


async def create_heats_based_on_setup(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    ordinal: int,
) -> Sequence[Heats]:
    """Create heats based on the affiliate's setup for a given year."""
    setups = await HeatsSetup.find_all(async_session=db_session, affiliate_id=affiliate_id)
    if not setups:
        return []

    existing_heats_stmt = select(Heats).where(
        (Heats.affiliate_id == affiliate_id)
        & (Heats.year == year)
        & (Heats.ordinal == ordinal)
        & (Heats.short_name.in_([setup.short_name for setup in setups])),
    )
    if (await db_session.execute(existing_heats_stmt)).scalars().first():
        raise conflict_exception(
            detail=f"Heats already exist for affiliate_id={affiliate_id}, year={year}, ordinal={ordinal} with short_names from setup. Cannot generate heats.",
        )

    event = await Events.find_or_raise(async_session=db_session, year=year, ordinal=ordinal)
    if not event.start_date:
        raise conflict_exception(detail=f"Event {year}.{ordinal} has no start_date defined")

    try:
        planned_heats = plan_heats(
            [
                SessionSetup(setup.short_name, setup.start_time, setup.end_time, setup.interval, setup.max_athletes)
                for setup in setups
            ],
            event_start=event.start_date.date(),
        )
    except InvalidSetupError as error:
        raise conflict_exception(detail=str(error)) from error

    created_heats = [
        Heats(
            short_name=planned.short_name,
            start_time=planned.start_time,
            affiliate_id=affiliate_id,
            year=year,
            ordinal=ordinal,
            max_athletes=planned.max_athletes,
        )
        for planned in planned_heats
    ]
    db_session.add_all(created_heats)
    await db_session.flush()
    for heat in created_heats:
        await db_session.refresh(heat)
    return created_heats


async def toggle_heat_assignments_published(
    db_session: AsyncSession,
    heat_id: UUID,
    published: bool,
) -> dict[str, int | str]:
    """Toggle the published status of all heat assignments for a specific heat."""
    return await _set_assignment_flag(db_session, heat_id, "published", published)


async def toggle_heat_assignments_locked(
    db_session: AsyncSession,
    heat_id: UUID,
    locked: bool,
) -> dict[str, int | str]:
    """Toggle the locked status of all heat assignments for a specific heat."""
    return await _set_assignment_flag(db_session, heat_id, "locked", locked)


async def _set_assignment_flag(
    db_session: AsyncSession,
    heat_id: UUID,
    flag: Literal["locked", "published"],
    value: bool,
) -> dict[str, int | str]:
    result = await db_session.execute(select(HeatAssignments).where(HeatAssignments.heat_id == heat_id))
    assignments = result.scalars().all()
    if not assignments:
        return {
            "updated_count": 0,
            "message": f"No heat assignments found for heat_id {heat_id}",
        }

    for assignment in assignments:
        if flag == "locked":
            assignment.is_locked = value
        else:
            assignment.is_published = value
    await db_session.flush()

    return {
        "updated_count": len(assignments),
        "message": f"Updated {len(assignments)} heat assignments to {flag}={value}",
    }


async def _refuse_if_locked(db_session: AsyncSession, heat_ids: Sequence[UUID], detail: str) -> None:
    """Raise a conflict if any assignment in these heats is locked."""
    stmt = select(HeatAssignments).where(
        HeatAssignments.heat_id.in_(heat_ids) & HeatAssignments.is_locked.is_(True),
    )
    if (await db_session.execute(stmt)).scalars().first():
        raise conflict_exception(detail=detail)
