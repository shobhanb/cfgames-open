"""Creating, editing, deleting, locking and publishing heats, on a real SQLite database."""

import datetime as dt
from typing import Any

import pytest
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.events.models import Events
from app.heat_assignments.models import HeatAssignments
from app.heats.models import Heats
from app.heats.schemas import HeatsUpdate
from app.heats.service import (
    create_heats_based_on_setup,
    delete_heat,
    delete_heats_by_criteria,
    toggle_heat_assignments_locked,
    toggle_heat_assignments_published,
    update_heat,
)
from app.heats_setup.constants import HEATS_SETUP
from app.heats_setup.models import HeatsSetup
from tests.support.cfmf import (
    AFFILIATE_ID,
    EVENT_START,
    ORDINAL,
    OTHER_AFFILIATE_ID,
    YEAR,
    Weekend,
    heat_time,
    make_assignment,
    make_heat,
)

pytestmark = pytest.mark.anyio

EVENT: dict[str, Any] = {"affiliate_id": AFFILIATE_ID, "year": YEAR, "ordinal": ORDINAL}


def add_event(session: AsyncSession, start_date: dt.datetime | None = EVENT_START) -> None:
    session.add(Events(year=YEAR, ordinal=ORDINAL, event="26.1", start_date=start_date))


async def heat_rows(session: AsyncSession) -> list[tuple[str, dt.datetime, int | None]]:
    session.expunge_all()
    heats = (await session.execute(select(Heats).order_by(Heats.start_time))).scalars().all()
    return [(heat.short_name, heat.start_time, heat.max_athletes) for heat in heats]


# Generating heats


async def test_generate_builds_the_cfmf_weekend(db_session: AsyncSession) -> None:
    add_event(db_session)
    db_session.add_all(HeatsSetup(**setup) for setup in HEATS_SETUP)
    db_session.add(
        HeatsSetup(
            affiliate_id=OTHER_AFFILIATE_ID, short_name="Fri AM", start_time="06:00", end_time="08:00", interval=30
        )
    )
    await db_session.flush()

    created = await create_heats_based_on_setup(db_session, **EVENT)

    assert {(heat.affiliate_id, heat.year, heat.ordinal) for heat in created} == {(AFFILIATE_ID, YEAR, ORDINAL)}
    assert await heat_rows(db_session) == [
        (name, heat_time(name.split()[0], time), 10)
        for name, times in (
            ("Fri PM", "17:30 18:00 18:30 19:00 19:30"),
            ("Sat AM", "06:00 06:30 07:00 07:30 08:00 08:30 09:00 09:30"),
            ("Sat PM", "17:30 18:00 18:30 19:00 19:30"),
            ("Sun AM", "06:00 06:30 07:00 07:30 08:00 08:30 09:00 09:30"),
            ("Mon AM", "08:00 08:30 09:00 09:30"),
            ("Mon PM", "18:00 18:30"),
        )
        for time in times.split()
    ]


async def test_generate_without_a_setup_creates_nothing(db_session: AsyncSession) -> None:
    add_event(db_session)

    assert await create_heats_based_on_setup(db_session, **EVENT) == []


async def test_generate_refuses_when_a_session_already_has_heats(db_session: AsyncSession) -> None:
    add_event(db_session)
    db_session.add_all(HeatsSetup(**setup) for setup in HEATS_SETUP)
    db_session.add(make_heat("Sun AM", "06:00"))
    await db_session.flush()

    with pytest.raises(HTTPException) as error:
        await create_heats_based_on_setup(db_session, **EVENT)

    assert error.value.status_code == 409
    assert error.value.detail.startswith("Heats already exist for affiliate_id=31316, year=2026, ordinal=1")


async def test_generate_ignores_heats_of_other_gyms_and_events(db_session: AsyncSession) -> None:
    add_event(db_session)
    db_session.add(HeatsSetup(**HEATS_SETUP[0]))
    db_session.add_all(
        [make_heat("Fri PM", "17:30", affiliate_id=OTHER_AFFILIATE_ID), make_heat("Fri PM", "17:30", ordinal=2)]
    )
    await db_session.flush()

    assert len(await create_heats_based_on_setup(db_session, **EVENT)) == 5


@pytest.mark.parametrize(
    ("add_the_event", "status", "detail"),
    [(False, 404, "Events not found"), (True, 409, "Event 2026.1 has no start_date defined")],
)
async def test_generate_needs_an_event_with_a_start_date(
    db_session: AsyncSession, add_the_event: bool, status: int, detail: str
) -> None:
    if add_the_event:
        add_event(db_session, start_date=None)
    db_session.add(HeatsSetup(**HEATS_SETUP[0]))
    await db_session.flush()

    with pytest.raises(HTTPException) as error:
        await create_heats_based_on_setup(db_session, **EVENT)

    assert (error.value.status_code, error.value.detail) == (status, detail)


async def test_generate_rejects_a_session_that_does_not_name_a_day(db_session: AsyncSession) -> None:
    add_event(db_session)
    db_session.add(
        HeatsSetup(affiliate_id=AFFILIATE_ID, short_name="Friday PM", start_time="18:00", end_time="19:00", interval=30)
    )
    await db_session.flush()

    with pytest.raises(HTTPException) as error:
        await create_heats_based_on_setup(db_session, **EVENT)

    assert error.value.status_code == 409
    assert error.value.detail == "Invalid day name 'Friday' in HeatsSetup.short_name 'Friday PM'"


# Locking and publishing


@pytest.mark.parametrize(
    ("toggle", "field", "argument"),
    [
        (toggle_heat_assignments_locked, "is_locked", "locked"),
        (toggle_heat_assignments_published, "is_published", "published"),
    ],
)
async def test_toggle_sets_one_flag_on_every_row_of_one_heat(
    db_session: AsyncSession, toggle: Any, field: str, argument: str
) -> None:
    target, other = make_heat("Fri PM", "17:30"), make_heat("Fri PM", "18:00")
    await Weekend(
        heats=[target, other],
        assignments=[make_assignment(target, 1), make_assignment(target, 2), make_assignment(other, 3)],
    ).save(db_session)

    async def flags() -> list[tuple[int | None, bool, bool]]:
        db_session.expunge_all()
        rows = (await db_session.execute(select(HeatAssignments))).scalars().all()
        return sorted((row.athlete_crossfit_id, row.is_locked, row.is_published) for row in rows)

    for value in (True, False):
        result = await toggle(db_session, target.id, **{argument: value})
        assert result == {"updated_count": 2, "message": f"Updated 2 heat assignments to {argument}={value}"}
        changed = (value, False) if field == "is_locked" else (False, value)
        assert await flags() == [(1, *changed), (2, *changed), (3, False, False)]


@pytest.mark.parametrize("toggle", [toggle_heat_assignments_locked, toggle_heat_assignments_published])
async def test_toggle_on_an_empty_heat_reports_zero(db_session: AsyncSession, toggle: Any) -> None:
    heat = make_heat("Fri PM", "17:30")
    await Weekend(heats=[heat]).save(db_session)

    assert await toggle(db_session, heat.id, True) == {
        "updated_count": 0,
        "message": f"No heat assignments found for heat_id {heat.id}",
    }


# Editing and deleting


async def test_update_changes_only_the_fields_that_were_sent(db_session: AsyncSession) -> None:
    await Weekend(heats=[make_heat("Fri PM", "17:30", 10)]).save(db_session)

    await update_heat(
        db_session,
        start_time=heat_time("Fri", "17:30"),
        **EVENT,
        heat_data=HeatsUpdate(start_time=heat_time("Fri", "17:45")),
    )

    assert await heat_rows(db_session) == [("Fri PM", heat_time("Fri", "17:45"), 10)]


async def test_deleting_a_heat_deletes_its_assignments(db_session: AsyncSession) -> None:
    gone, kept = make_heat("Fri PM", "17:30"), make_heat("Fri PM", "18:00")
    await Weekend(heats=[gone, kept], assignments=[make_assignment(gone, 1), make_assignment(kept, 2)]).save(db_session)
    db_session.expunge_all()

    await delete_heat(db_session, start_time=heat_time("Fri", "17:30"), **EVENT)

    rows = (await db_session.execute(select(HeatAssignments))).scalars().all()
    assert [row.athlete_crossfit_id for row in rows] == [2]


async def test_bulk_delete_is_limited_to_the_gym_and_event(db_session: AsyncSession) -> None:
    await Weekend(
        heats=[
            make_heat("Fri PM", "17:30"),
            make_heat("Fri PM", "18:00"),
            make_heat("Fri PM", "18:30", ordinal=2),
            make_heat("Fri PM", "19:00", affiliate_id=OTHER_AFFILIATE_ID),
        ]
    ).save(db_session)
    db_session.expunge_all()

    assert await delete_heats_by_criteria(db_session, **EVENT) == 2
    assert [start.strftime("%H:%M") for _, start, _ in await heat_rows(db_session)] == ["18:30", "19:00"]
    assert await delete_heats_by_criteria(db_session, **EVENT) == 0


async def test_heats_with_locked_assignments_cannot_be_changed_or_deleted(db_session: AsyncSession) -> None:
    locked, unlocked = make_heat("Fri PM", "17:30"), make_heat("Fri PM", "18:00")
    await Weekend(
        heats=[locked, unlocked],
        assignments=[make_assignment(locked, 1), make_assignment(locked, 2, locked=True)],
    ).save(db_session)
    key: dict[str, Any] = {"start_time": heat_time("Fri", "17:30"), **EVENT}

    for attempt, detail in (
        (
            update_heat(db_session, **key, heat_data=HeatsUpdate(max_athletes=5)),
            "Cannot update heat: heat has locked assignments",
        ),
        (delete_heat(db_session, **key), "Cannot delete heat: heat has locked assignments"),
        (delete_heats_by_criteria(db_session, **EVENT), "Cannot delete heats: some heats have locked assignments"),
    ):
        with pytest.raises(HTTPException) as error:
            await attempt
        assert (error.value.status_code, error.value.detail) == (409, detail)

    assert len(await heat_rows(db_session)) == 2
