"""The heat assignment routes as the manage-heats and my-heats pages use them."""

from collections.abc import AsyncIterator

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.heat_assignments.views import heat_assignments_router
from tests.support.api import MEMBER_CROSSFIT_ID, api_client, as_user
from tests.support.cfmf import (
    AFFILIATE_ID,
    ORDINAL,
    OTHER_AFFILIATE_ID,
    YEAR,
    Weekend,
    make_assignment,
    make_athlete,
    make_heat,
    make_judge,
    make_preferences,
)

pytestmark = pytest.mark.anyio

EVENT = {"affiliate_id": AFFILIATE_ID, "year": YEAR, "ordinal": ORDINAL}
ADMIN = as_user("cfmf-admin")

FRI_1730 = make_heat("Fri PM", "17:30")
OTHER_GYM_HEAT = make_heat("Fri PM", "17:30", affiliate_id=OTHER_AFFILIATE_ID)


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[AsyncClient]:
    await Weekend(
        heats=[make_heat("Fri PM", "17:30"), make_heat("Fri PM", "17:30", affiliate_id=OTHER_AFFILIATE_ID)],
        athletes=[make_athlete(MEMBER_CROSSFIT_ID), make_athlete(1002)],
        preferences=[*make_preferences(MEMBER_CROSSFIT_ID, "Fri PM"), *make_preferences(1002, "NA")],
        judges=[make_judge(5001)],
    ).save(db_session)
    async with api_client(db_session, [heat_assignments_router]) as client:
        yield client


async def add_assignment(client: AsyncClient, **fields: object) -> dict:
    response = await client.post(
        "/heat_assignments/", headers=ADMIN, json={"heat_id": str(FRI_1730.id), "athlete_crossfit_id": 1002, **fields}
    )
    assert response.status_code == 201
    return response.json()


async def test_assign_athletes_then_judges(client: AsyncClient) -> None:
    athletes = await client.post("/heat_assignments/assign-athletes", headers=ADMIN, json=EVENT)
    judges = await client.post("/heat_assignments/assign-judges", headers=ADMIN, json=EVENT)

    assert athletes.status_code == judges.status_code == 200
    assert athletes.json() == {
        "heats_processed": 1,
        "athletes_assigned": 1,
        "skipped_athletes": [
            {"crossfit_id": 1002, "name": "Athlete 1002", "reason": "Not available (NA at preference 0)"},
        ],
    }
    assert judges.json() == {"heats_processed": 1, "judges_assigned": 1}

    [assignment] = (await client.get("/heat_assignments/", headers=ADMIN)).json()
    assert assignment.pop("id")
    assert assignment == {
        "heat_id": str(FRI_1730.id),
        "athlete_crossfit_id": MEMBER_CROSSFIT_ID,
        "athlete_name": f"Athlete {MEMBER_CROSSFIT_ID}",
        "judge_crossfit_id": 5001,
        "judge_name": "Judge 5001",
        "preference_nbr": 1,
        "is_locked": False,
        "is_published": False,
    }


async def test_deprecated_combined_route_runs_both_passes(client: AsyncClient) -> None:
    response = await client.post("/heat_assignments/assign-random", headers=ADMIN, json=EVENT)

    assert response.status_code == 200
    assert {**response.json(), "skipped_athletes": len(response.json()["skipped_athletes"])} == {
        "assigned_count": 2,
        "heats_processed": 1,
        "athletes_assigned": 1,
        "judges_assigned": 1,
        "skipped_athletes": 1,
    }


async def test_manual_add_edit_clear_and_remove(client: AsyncClient) -> None:
    created = await add_assignment(client)
    url = f"/heat_assignments/{created['id']}"
    assert created["athlete_name"] == "Athlete 1002"  # Looked up when the page does not send it.
    assert (created["is_locked"], created["is_published"]) == (False, False)

    edited = await client.patch(url, headers=ADMIN, json={"judge_crossfit_id": 5001, "judge_name": "Judge 5001"})
    assert (edited.json()["athlete_crossfit_id"], edited.json()["judge_name"]) == (1002, "Judge 5001")

    without_athlete = await client.patch(f"{url}/clear-athlete", headers=ADMIN)
    assert without_athlete.json()["athlete_name"] is None
    assert without_athlete.json()["judge_crossfit_id"] == 5001

    without_judge = await client.patch(f"{url}/clear-judge", headers=ADMIN)
    assert without_judge.json()["judge_crossfit_id"] is None

    assert (await client.delete(url, headers=ADMIN)).status_code == 204
    assert (await client.get(url, headers=ADMIN)).status_code == 404


async def test_delete_unlocked_keeps_locked(client: AsyncClient) -> None:
    locked = await add_assignment(client, is_locked=True)
    await add_assignment(client, athlete_crossfit_id=MEMBER_CROSSFIT_ID)

    response = await client.post("/heat_assignments/delete-unlocked", headers=ADMIN, json=EVENT)

    assert response.json()["deleted_count"] == 1
    assert [row["id"] for row in (await client.get("/heat_assignments/", headers=ADMIN)).json()] == [locked["id"]]


async def test_members_see_their_heat_only_once_it_is_published(client: AsyncClient) -> None:
    member, event = as_user("cfmf-member"), {"year": YEAR, "ordinal": ORDINAL}
    created = await add_assignment(client, athlete_crossfit_id=MEMBER_CROSSFIT_ID)
    assert (await client.get("/heat_assignments/me-athlete", headers=member, params=event)).status_code == 404

    await client.patch(f"/heat_assignments/{created['id']}", headers=ADMIN, json={"is_published": True})

    response = await client.get("/heat_assignments/me-athlete", headers=member, params=event)
    assert response.json()["id"] == created["id"]
    assert (await client.get("/heat_assignments/me-judge", headers=member, params=event)).status_code == 404


async def visible_to(client: AsyncClient, headers: dict[str, str] | None) -> list[int]:
    """Return the athletes in the list, checking that each row can also be opened on its own."""
    rows = (await client.get("/heat_assignments/", headers=headers)).json()
    for row in rows:
        assert (await client.get(f"/heat_assignments/{row['id']}", headers=headers)).json() == row
    return [row["athlete_crossfit_id"] for row in rows]


async def test_unpublished_assignments_are_only_shown_to_admins_of_the_gym(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    db_session.add_all(
        [
            make_assignment(FRI_1730, 1, published=True),
            make_assignment(FRI_1730, 2),
            make_assignment(OTHER_GYM_HEAT, 3, published=True),
            hidden := make_assignment(OTHER_GYM_HEAT, 4),
        ]
    )
    await db_session.commit()

    published = [1, 3]
    assert await visible_to(client, None) == published
    assert await visible_to(client, as_user("cfmf-member")) == published
    assert await visible_to(client, as_user("unverified-admin")) == published
    assert await visible_to(client, ADMIN) == [1, 2, 3]
    assert await visible_to(client, as_user("other-gym-admin")) == [1, 3, 4]
    assert await visible_to(client, as_user("super-admin")) == [1, 2, 3, 4]
    assert (await client.get(f"/heat_assignments/{hidden.id}", headers=ADMIN)).status_code == 404


async def test_published_heats_can_be_read_with_a_token_that_no_longer_works(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    db_session.add(make_assignment(FRI_1730, 1, published=True))
    await db_session.commit()

    assert await visible_to(client, as_user("expired-token")) == [1]


async def test_assignments_are_listed_in_the_order_they_were_added(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """The first row of a heat decides whether the pages show it as locked or published."""
    sat_0600 = make_heat("Sat AM", "06:00")
    db_session.add(sat_0600)
    await db_session.flush()
    order = [30, 10, 50, 20, 40]
    for number, crossfit_id in enumerate(order):
        db_session.add(make_assignment([sat_0600, FRI_1730][number % 2], crossfit_id, published=True))
        await db_session.flush()
    await db_session.commit()

    for headers in (None, ADMIN, as_user("super-admin")):
        assert await visible_to(client, headers) == order


@pytest.mark.parametrize("route", ["assign-athletes", "assign-judges", "assign-random", "delete-unlocked"])
@pytest.mark.parametrize(
    ("user", "status"), [("other-gym-admin", 403), ("cfmf-member", 401), ("unverified-admin", 401)]
)
async def test_event_wide_routes_need_an_admin_of_the_gym(
    client: AsyncClient, route: str, user: str, status: int
) -> None:
    response = await client.post(f"/heat_assignments/{route}", headers=as_user(user), json=EVENT)

    assert response.status_code == status


async def test_admin_cannot_edit_or_add_to_another_gyms_heats(client: AsyncClient, db_session: AsyncSession) -> None:
    theirs = make_assignment(OTHER_GYM_HEAT, 1002)
    db_session.add(theirs)
    await db_session.commit()

    for method, url, body in (
        ("PATCH", f"/heat_assignments/{theirs.id}", {"is_locked": True}),
        ("PATCH", f"/heat_assignments/{theirs.id}/clear-athlete", None),
        ("DELETE", f"/heat_assignments/{theirs.id}", None),
        ("POST", "/heat_assignments/", {"heat_id": str(OTHER_GYM_HEAT.id), "athlete_crossfit_id": 1002}),
    ):
        response = await client.request(method, url, headers=ADMIN, json=body)
        assert response.status_code == 403, (method, url)
