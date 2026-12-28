"""Automatic team assignment, which should leave the teams balanced."""

from collections import Counter

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.athlete.models import Athlete
from app.athlete.service import random_assign_db_athletes
from tests.support.cfmf import (
    AFFILIATE_ID,
    OTHER_AFFILIATE_ID,
    YEAR,
    make_athlete,
    make_judge,
)

pytestmark = pytest.mark.anyio

TEAMS = ["Blue", "Red"]


async def assign(session: AsyncSession) -> Counter[str]:
    """Assign everyone in "Independent" and return this year's team sizes."""
    await session.flush()
    await random_assign_db_athletes(
        session, AFFILIATE_ID, YEAR, assign_from_team_name="Independent", assign_to_team_names=TEAMS
    )
    session.expunge_all()
    stmt = select(Athlete.team_name).where(Athlete.affiliate_id == AFFILIATE_ID, Athlete.year == YEAR)
    return Counter((await session.execute(stmt)).scalars().all())


async def test_athletes_are_shared_evenly(db_session: AsyncSession) -> None:
    db_session.add_all([make_athlete(1, team_name="Blue"), make_athlete(2, team_name="Red")])
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 20))

    assert await assign(db_session) == {"Blue": 6, "Red": 6}


@pytest.mark.parametrize("elsewhere", [{"year": YEAR - 1}, {"affiliate_id": OTHER_AFFILIATE_ID}])
async def test_teams_of_other_years_and_gyms_do_not_count(db_session: AsyncSession, elsewhere: dict[str, int]) -> None:
    db_session.add_all([make_athlete(1, team_name="Blue"), make_athlete(2, team_name="Red")])
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 20))
    db_session.add_all(make_athlete(n, team_name="Blue", **elsewhere) for n in range(100, 108))

    assert await assign(db_session) == {"Blue": 6, "Red": 6}


async def test_empty_teams_are_filled(db_session: AsyncSession) -> None:
    db_session.add_all(make_athlete(n, team_name="Independent") for n in range(10, 14))

    assert await assign(db_session) == {"Blue": 2, "Red": 2}


async def test_judges_are_spread_across_teams(db_session: AsyncSession) -> None:
    db_session.add_all(make_athlete(n, team_name="Independent", gender="F") for n in range(10, 16))
    db_session.add_all([make_judge(10), make_judge(11)])
    await assign(db_session)

    stmt = select(Athlete.team_name).where(Athlete.crossfit_id.in_([10, 11]))
    assert sorted((await db_session.execute(stmt)).scalars().all()) == TEAMS


async def test_judges_from_later_categories_are_assigned_before_athletes(db_session: AsyncSession) -> None:
    """Judges are placed across every category before non-judges, so they stay split across teams."""
    db_session.add_all(
        [
            make_athlete(10, team_name="Independent", gender="F", age_category="Open"),
            make_athlete(11, team_name="Independent", gender="F", age_category="Open"),
            make_athlete(12, team_name="Independent", gender="F", age_category="Masters 35-45"),
        ]
    )
    db_session.add_all([make_judge(10), make_judge(12)])
    await assign(db_session)

    stmt = select(Athlete.team_name).where(Athlete.crossfit_id.in_([10, 12]))
    assert sorted((await db_session.execute(stmt)).scalars().all()) == TEAMS
