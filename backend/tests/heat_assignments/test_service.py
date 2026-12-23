"""Loading, saving and deleting around the assignment rules, on a real SQLite database."""

from collections.abc import Awaitable, Callable
from typing import Any

import pytest
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.heat_assignments.models import HeatAssignments
from app.heat_assignments.service import (
    assign_athletes_randomly,
    assign_judges_randomly,
    delete_heat_assignments_by_criteria,
    delete_unlocked_heat_assignments,
)
from tests.support.cfmf import (
    AFFILIATE_ID,
    ORDINAL,
    OTHER_AFFILIATE_ID,
    YEAR,
    Weekend,
    make_assignment,
    make_athlete,
    make_availability,
    make_heat,
    make_judge,
    make_preferences,
    make_preferred_athlete,
    random_weekend,
)
from tests.support.stable_random import StableRandom

pytestmark = pytest.mark.anyio

EVENT: dict[str, Any] = {"affiliate_id": AFFILIATE_ID, "year": YEAR, "ordinal": ORDINAL}


async def saved_rows(session: AsyncSession) -> dict[tuple, tuple]:
    """Return every saved assignment as (heat, athlete) -> the rest of the row."""
    session.expunge_all()
    rows = (await session.execute(select(HeatAssignments))).scalars().all()
    return {
        (row.heat_id, row.athlete_crossfit_id): (
            row.athlete_name,
            row.judge_crossfit_id,
            row.judge_name,
            row.preference_nbr,
            row.is_locked,
            row.is_published,
        )
        for row in rows
    }


async def test_athletes_are_saved_with_names_preferences_and_unlocked(db_session: AsyncSession) -> None:
    fri_1730, fri_1800 = make_heat("Fri PM", "17:30"), make_heat("Fri PM", "18:00")
    await Weekend(
        heats=[fri_1800, fri_1730],
        athletes=[make_athlete(1), make_athlete(2), make_athlete(3)],
        preferences=[
            *make_preferences(1, "Fri PM"),
            *make_preferences(2, "Sat AM", "Fri PM"),
            *make_preferences(3, "NA"),
        ],
        preferred_athletes=[make_preferred_athlete(2, "Fri 6PM")],
    ).save(db_session)

    result = await assign_athletes_randomly(db_session, **EVENT)

    assert result == {
        "heats_processed": 2,
        "athletes_assigned": 2,
        "skipped_athletes": [
            {"crossfit_id": 3, "name": "Athlete 3", "reason": "Not available (NA at preference 0)"},
        ],
    }
    assert await saved_rows(db_session) == {
        (fri_1730.id, 1): ("Athlete 1", None, None, 1, False, False),
        (fri_1800.id, 2): ("Athlete 2", None, None, 0, False, False),
    }


async def test_judges_are_saved_on_the_existing_rows(db_session: AsyncSession) -> None:
    fri_1730 = make_heat("Fri PM", "17:30")
    busy, free = make_judge(50, preferred=True), make_judge(51)
    await Weekend(
        heats=[fri_1730],
        judges=[busy, free],
        availability=[make_availability(busy, "Fri 5PM", available=False)],
        assignments=[make_assignment(fri_1730, 1)],
    ).save(db_session)

    result = await assign_judges_randomly(db_session, **EVENT)

    assert result == {"heats_processed": 1, "judges_assigned": 1}
    assert await saved_rows(db_session) == {(fri_1730.id, 1): ("Athlete 1", 51, "Judge 51", 1, False, False)}


@pytest.mark.parametrize("seed", range(5))
async def test_locked_and_published_assignments_are_left_untouched(db_session: AsyncSession, seed: int) -> None:
    weekend = random_weekend(200 + seed)
    weekend.assignments = [
        make_assignment(weekend.heats[number], 1000 + number, 5000 + number, locked=True, published=number % 2 == 0)
        for number in range(8)
    ]
    weekend.judges += [
        make_judge(5000 + number)
        for number in range(8)
        if 5000 + number not in {judge.crossfit_id for judge in weekend.judges}
    ]
    await weekend.save(db_session)
    before = await saved_rows(db_session)

    await assign_athletes_randomly(db_session, **EVENT, rng=StableRandom(seed))
    await assign_judges_randomly(db_session, **EVENT, rng=StableRandom(seed))

    after = await saved_rows(db_session)
    assert {key: after[key] for key in before} == before
    # Someone who is already in a locked heat is not entered anywhere else.
    assert sum(1 for _, athlete_id in after if athlete_id in {1000 + number for number in range(8)}) == 8


async def test_locking_does_not_stop_empty_places_from_being_filled(db_session: AsyncSession) -> None:
    """Locking blocks edits on the manage-heats page. The two passes have never looked at it."""
    fri_1730 = make_heat("Fri PM", "17:30")
    await Weekend(
        heats=[fri_1730],
        athletes=[make_athlete(2)],
        preferences=make_preferences(2, "Fri PM"),
        judges=[make_judge(50)],
        assignments=[make_assignment(fri_1730, 1, locked=True)],
    ).save(db_session)

    await assign_athletes_randomly(db_session, **EVENT)
    await assign_judges_randomly(db_session, **EVENT)

    rows = await saved_rows(db_session)
    assert set(rows) == {(fri_1730.id, 1), (fri_1730.id, 2)}
    assert rows[fri_1730.id, 1][1] == 50


async def test_running_the_athlete_pass_again_adds_nobody_twice(db_session: AsyncSession) -> None:
    await random_weekend(321).save(db_session)
    await assign_athletes_randomly(db_session, **EVENT)
    first = await saved_rows(db_session)

    result = await assign_athletes_randomly(db_session, **EVENT)

    assert result["athletes_assigned"] == 0
    assert await saved_rows(db_session) == first


async def test_other_gyms_and_other_events_are_not_touched(db_session: AsyncSession) -> None:
    ours = make_heat("Fri PM", "17:30")
    other_gym = make_heat("Fri PM", "17:30", affiliate_id=OTHER_AFFILIATE_ID)
    other_event = make_heat("Fri PM", "17:30", ordinal=2)
    await Weekend(
        heats=[ours, other_gym, other_event],
        athletes=[make_athlete(1), make_athlete(9, affiliate_id=OTHER_AFFILIATE_ID)],
        preferences=[*make_preferences(1, "Fri PM"), *make_preferences(9, "Fri PM")],
        judges=[make_judge(50), make_judge(59, preferred=True, affiliate_id=OTHER_AFFILIATE_ID)],
        assignments=[make_assignment(other_gym, 1), make_assignment(other_event, 1)],
    ).save(db_session)

    await assign_athletes_randomly(db_session, **EVENT)
    await assign_judges_randomly(db_session, **EVENT)

    rows = await saved_rows(db_session)
    # Being entered in the other event does not stop athlete 1 from being placed in this one.
    assert set(rows) == {(ours.id, 1), (other_gym.id, 1), (other_event.id, 1)}
    assert rows[ours.id, 1][1] == 50
    assert rows[other_gym.id, 1][1] is None
    assert rows[other_event.id, 1][1] is None


async def test_judges_are_assigned_after_a_judge_with_heats_was_deleted(db_session: AsyncSession) -> None:
    fri_1730 = make_heat("Fri PM", "17:30")
    await Weekend(
        heats=[fri_1730],
        judges=[make_judge(50)],
        assignments=[make_assignment(fri_1730, 1, 99), make_assignment(fri_1730, 2)],
    ).save(db_session)

    result = await assign_judges_randomly(db_session, **EVENT)

    assert result["judges_assigned"] == 1
    rows = await saved_rows(db_session)
    assert rows[fri_1730.id, 1][1:3] == (99, "Judge 99")
    assert rows[fri_1730.id, 2][1:3] == (50, "Judge 50")


@pytest.mark.parametrize("assign", [assign_athletes_randomly, assign_judges_randomly])
async def test_an_event_without_heats_is_not_found(
    db_session: AsyncSession, assign: Callable[..., Awaitable[dict]]
) -> None:
    with pytest.raises(HTTPException) as error:
        await assign(db_session, **EVENT)

    assert error.value.status_code == 404
    assert error.value.detail == "No heats found for affiliate_id=31316, year=2026, ordinal=1"


async def test_heats_without_athletes_or_judges_give_an_empty_result(db_session: AsyncSession) -> None:
    await Weekend(heats=[make_heat("Fri PM", "17:30")]).save(db_session)

    assert await assign_athletes_randomly(db_session, **EVENT) == {
        "heats_processed": 1,
        "athletes_assigned": 0,
        "skipped_athletes": [],
    }
    assert await assign_judges_randomly(db_session, **EVENT) == {"heats_processed": 1, "judges_assigned": 0}


async def test_delete_unlocked_keeps_locked_rows(db_session: AsyncSession) -> None:
    ours = make_heat("Fri PM", "17:30")
    other_event = make_heat("Fri PM", "17:30", ordinal=2)
    await Weekend(
        heats=[ours, other_event],
        assignments=[
            make_assignment(ours, 1, locked=True),
            make_assignment(ours, 2),
            make_assignment(ours, 3, published=True),
            make_assignment(other_event, 4),
        ],
    ).save(db_session)

    result = await delete_unlocked_heat_assignments(db_session, **EVENT)

    assert result == {
        "deleted_count": 2,
        "heats_found": 1,
        "message": "Deleted 2 unlocked heat assignments from 1 heats",
    }
    assert set(await saved_rows(db_session)) == {(ours.id, 1), (other_event.id, 4)}


async def test_delete_by_criteria_removes_locked_rows_too(db_session: AsyncSession) -> None:
    ours = make_heat("Fri PM", "17:30")
    await Weekend(
        heats=[ours],
        assignments=[make_assignment(ours, 1, locked=True), make_assignment(ours, 2)],
    ).save(db_session)

    result = await delete_heat_assignments_by_criteria(db_session, **EVENT)

    assert result == {"deleted_count": 2, "heats_found": 1, "message": "Deleted 2 heat assignments from 1 heats"}
    assert await saved_rows(db_session) == {}


@pytest.mark.parametrize("delete", [delete_unlocked_heat_assignments, delete_heat_assignments_by_criteria])
async def test_deleting_without_heats_reports_zero(
    db_session: AsyncSession, delete: Callable[..., Awaitable[dict]]
) -> None:
    assert await delete(db_session, **EVENT) == {
        "deleted_count": 0,
        "heats_found": 0,
        "message": "No heats found for affiliate_id=31316, year=2026, ordinal=1",
    }
