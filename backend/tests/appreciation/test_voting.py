"""Casting appreciation votes."""

from collections.abc import AsyncIterator
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.appreciation.views import appreciation_router
from app.appreciation_status.models import AppreciationStatus
from tests.support.api import MEMBER_CROSSFIT_ID, api_client, as_user
from tests.support.cfmf import AFFILIATE_ID, OTHER_AFFILIATE_ID, YEAR

pytestmark = pytest.mark.anyio

MEMBER = as_user("cfmf-member")


def vote(**overrides: Any) -> dict[str, Any]:
    return {
        "crossfit_id": MEMBER_CROSSFIT_ID,
        "affiliate_id": AFFILIATE_ID,
        "year": YEAR,
        "ordinal": 1,
        "team_vote_crossfit_id": 1002,
        "team_vote_text": "Great effort",
        "non_team_vote_crossfit_id": 1003,
        "non_team_vote_text": None,
    } | overrides


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[AsyncClient]:
    db_session.add_all(
        AppreciationStatus(affiliate_id=affiliate_id, year=YEAR, ordinal=1)
        for affiliate_id in (AFFILIATE_ID, OTHER_AFFILIATE_ID)
    )
    async with api_client(db_session, [appreciation_router]) as client:
        yield client


async def results(client: AsyncClient, user: str, affiliate_id: int) -> dict[int, int]:
    response = await client.get(
        "/appreciation/results",
        headers=as_user(user),
        params={"affiliate_id": affiliate_id, "year": YEAR, "ordinal": 1},
    )
    return {row["crossfit_id"]: row["total_votes"] for row in response.json()}


async def test_members_can_vote_and_change_their_vote_while_voting_is_open(client: AsyncClient) -> None:
    assert (await client.post("/appreciation/", headers=MEMBER, json=vote())).status_code == 202
    assert (
        await client.post("/appreciation/", headers=MEMBER, json=vote(team_vote_crossfit_id=1004))
    ).status_code == 202

    assert await results(client, "cfmf-admin", AFFILIATE_ID) == {1003: 1, 1004: 1}
    assert (await client.post("/appreciation/", headers=MEMBER, json=vote(ordinal=2))).status_code == 401


async def test_nobody_can_vote_as_someone_else(client: AsyncClient) -> None:
    assert (await client.post("/appreciation/", headers=MEMBER, json=vote(crossfit_id=1002))).status_code == 401


async def test_members_cannot_vote_in_another_gym(client: AsyncClient) -> None:
    response = await client.post("/appreciation/", headers=MEMBER, json=vote(affiliate_id=OTHER_AFFILIATE_ID))

    assert response.status_code == 401
    assert await results(client, "other-gym-admin", OTHER_AFFILIATE_ID) == {}
