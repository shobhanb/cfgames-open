"""Team names used when assigning athletes into teams."""

from collections.abc import AsyncIterator

import pytest
from fastapi import HTTPException
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.athlete.models import Athlete
from app.athlete.service import get_db_team_names, random_assign_db_athletes
from app.athlete.views import athlete_router
from tests.support.api import api_client, as_user
from tests.support.cfmf import AFFILIATE_ID, OTHER_AFFILIATE_ID, YEAR, make_athlete

pytestmark = pytest.mark.anyio

ADMIN = as_user("cfmf-admin")


async def team_names(session: AsyncSession) -> set[str]:
    return {row["team_name"] for row in await get_db_team_names(session, AFFILIATE_ID, YEAR)}


async def assign(
    session: AsyncSession,
    *targets: str,
    source: str = "Independent",
) -> None:
    await session.flush()
    await random_assign_db_athletes(
        session,
        AFFILIATE_ID,
        YEAR,
        assign_from_team_name=source,
        assign_to_team_names=list(targets),
    )


async def athlete_team(session: AsyncSession, crossfit_id: int) -> str:
    stmt = select(Athlete.team_name).where(
        Athlete.crossfit_id == crossfit_id, Athlete.affiliate_id == AFFILIATE_ID, Athlete.year == YEAR
    )
    return (await session.execute(stmt)).scalar_one()


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[AsyncClient]:
    async with api_client(db_session, [athlete_router]) as client:
        yield client


async def test_new_team_names_appear_after_assignment(db_session: AsyncSession) -> None:
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 14))

    await assign(db_session, "Blue", "Red")

    assert {"Blue", "Red"} <= await team_names(db_session)


async def test_source_as_target_is_refused_and_moves_nobody(db_session: AsyncSession) -> None:
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 14))

    with pytest.raises(HTTPException) as error:
        await assign(db_session, "Independent", "Red")

    assert error.value.status_code == 400
    assert {await athlete_team(db_session, n) for n in range(10, 14)} == {"Independent"}


async def test_no_targets_is_refused(db_session: AsyncSession) -> None:
    db_session.add(make_athlete(10, team_name="Independent"))

    with pytest.raises(HTTPException) as error:
        await assign(db_session)

    assert error.value.status_code == 400
    assert await athlete_team(db_session, 10) == "Independent"


async def test_empty_source_returns_an_empty_list(db_session: AsyncSession) -> None:
    await db_session.flush()
    assert (
        await random_assign_db_athletes(db_session, AFFILIATE_ID, YEAR, "Nobody", ["Red"])
    ) == []


async def test_extra_spaces_are_collapsed_in_a_new_name(db_session: AsyncSession) -> None:
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 12))

    await assign(db_session, "  Red   Team ")

    assert await team_names(db_session) == {"Red Team"}


async def test_new_name_that_matches_an_existing_team_is_a_conflict(db_session: AsyncSession) -> None:
    db_session.add(make_athlete(1, team_name="1. Red"))
    db_session.add(make_athlete(10, team_name="Independent"))

    with pytest.raises(HTTPException) as error:
        await assign(db_session, "red")

    assert error.value.status_code == 409
    assert await athlete_team(db_session, 10) == "Independent"


async def test_two_near_identical_new_names_are_refused(db_session: AsyncSession) -> None:
    db_session.add(make_athlete(10, team_name="Independent"))

    with pytest.raises(HTTPException) as error:
        await assign(db_session, "Red Team", "red  team")

    assert error.value.status_code == 400
    assert await athlete_team(db_session, 10) == "Independent"


@pytest.mark.parametrize("name", ["7", "  "])
async def test_names_without_letters_are_refused(db_session: AsyncSession, name: str) -> None:
    db_session.add(make_athlete(10, team_name="Independent"))

    with pytest.raises(HTTPException) as error:
        await assign(db_session, name)

    assert error.value.status_code == 400
    assert await athlete_team(db_session, 10) == "Independent"


async def test_a_leading_number_does_not_split_the_name(db_session: AsyncSession) -> None:
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 12))

    await assign(db_session, "1. Peg, Legs and Co")

    assert await team_names(db_session) == {"1. Peg, Legs and Co"}


async def test_two_existing_teams_that_share_a_display_name_can_both_be_chosen(
    db_session: AsyncSession,
) -> None:
    db_session.add_all(
        [make_athlete(1, team_name="1. Red"), make_athlete(2, team_name="2. Red")]
        + [make_athlete(n, team_name="Independent") for n in range(10, 14)]
    )

    await assign(db_session, "1. Red", "2. Red")

    assigned = {await athlete_team(db_session, n) for n in range(10, 14)}
    assert assigned == {"1. Red", "2. Red"}


@pytest.mark.parametrize("elsewhere", [{"year": YEAR - 1}, {"affiliate_id": OTHER_AFFILIATE_ID}])
async def test_a_name_from_another_gym_or_year_is_not_an_existing_team(
    db_session: AsyncSession, elsewhere: dict[str, int]
) -> None:
    db_session.add(make_athlete(1, team_name="1. Red", **elsewhere))
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 12))

    await assign(db_session, "Red")

    assert "Red" in await team_names(db_session)


async def test_assignment_errors_return_a_string_detail(client: AsyncClient, db_session: AsyncSession) -> None:
    db_session.add(make_athlete(10, team_name="Independent"))
    await db_session.commit()

    response = await client.post(
        "/athlete/team/random_assign",
        headers=ADMIN,
        json={
            "affiliate_id": AFFILIATE_ID,
            "year": YEAR,
            "assign_from_team_name": "Independent",
            "assign_to_team_names": [],
        },
    )

    assert response.status_code == 400
    assert isinstance(response.json()["detail"], str)
