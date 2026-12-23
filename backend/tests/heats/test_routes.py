"""The heats and heats setup routes as the heat management pages use them."""

from collections.abc import AsyncIterator
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.events.models import Events
from app.heats.views import heats_router
from app.heats_setup.constants import HEATS_SETUP
from app.heats_setup.models import HeatsSetup
from app.heats_setup.views import heats_setup_router
from tests.support.api import api_client, as_user
from tests.support.cfmf import (
    AFFILIATE_ID,
    EVENT_START,
    ORDINAL,
    OTHER_AFFILIATE_ID,
    YEAR,
    make_assignment,
    make_heat,
)

pytestmark = pytest.mark.anyio

EVENT = {"affiliate_id": AFFILIATE_ID, "year": YEAR, "ordinal": ORDINAL}
EVENT_PATH = f"{YEAR}/{AFFILIATE_ID}/{ORDINAL}"
ADMIN = as_user("cfmf-admin")


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[AsyncClient]:
    db_session.add(Events(year=YEAR, ordinal=ORDINAL, event="26.1", start_date=EVENT_START))
    db_session.add_all(HeatsSetup(**setup) for setup in HEATS_SETUP)
    async with api_client(db_session, [heats_router, heats_setup_router]) as client:
        yield client


async def test_generate_then_list_edit_and_delete(client: AsyncClient) -> None:
    generated = await client.post("/heats/generate", headers=ADMIN, params=EVENT)
    assert generated.status_code == 201
    assert len(generated.json()) == 32

    listed = (await client.get(f"/heats/filter/{EVENT_PATH}")).json()
    assert [heat["start_time"] for heat in listed] == sorted(heat["start_time"] for heat in listed)
    first = listed[0]
    assert (first["short_name"], first["start_time"], first["max_athletes"]) == ("Fri PM", "2026-02-27T17:30:00", 10)

    edited = await client.patch(
        f"/heats/{EVENT_PATH}/{first['start_time']}",
        headers=ADMIN,
        json={"start_time": "2026-02-27T17:15", "max_athletes": 8},
    )
    assert (edited.json()["id"], edited.json()["start_time"]) == (first["id"], "2026-02-27T17:15:00")

    deleted = await client.delete(f"/heats/{EVENT_PATH}/2026-02-27T17:15:00", headers=ADMIN)
    assert deleted.status_code == 204

    assert (await client.delete("/heats/bulk", headers=ADMIN, params=EVENT)).json() == {"deleted_count": 31}
    assert (await client.get(f"/heats/filter/{EVENT_PATH}")).json() == []


async def test_generating_twice_is_a_conflict_and_changes_nothing(client: AsyncClient) -> None:
    await client.post("/heats/generate", headers=ADMIN, params=EVENT)

    assert (await client.post("/heats/generate", headers=ADMIN, params=EVENT)).status_code == 409
    assert len((await client.get(f"/heats/filter/{EVENT_PATH}")).json()) == 32


async def test_lock_and_publish_one_heat(client: AsyncClient, db_session: AsyncSession) -> None:
    heat = make_heat("Fri AM", "07:00")
    assignment = make_assignment(heat, 1)
    db_session.add(heat)
    await db_session.flush()
    db_session.add(assignment)
    await db_session.commit()

    locked = await client.post("/heats/toggle-locked", headers=ADMIN, json={"heat_id": str(heat.id), "locked": True})
    published = await client.post(
        "/heats/toggle-published", headers=ADMIN, json={"heat_id": str(heat.id), "published": True}
    )

    assert locked.json() == {"updated_count": 1, "message": "Updated 1 heat assignments to locked=True"}
    assert published.json() == {"updated_count": 1, "message": "Updated 1 heat assignments to published=True"}
    await db_session.refresh(assignment)
    assert (assignment.is_locked, assignment.is_published) == (True, True)
    assert (await client.delete("/heats/bulk", headers=ADMIN, params=EVENT)).status_code == 409


async def test_setup_edits_change_what_is_generated(client: AsyncClient) -> None:
    setups = (await client.get(f"/heats_setup/affiliate/{AFFILIATE_ID}", headers=ADMIN)).json()
    monday = next(setup for setup in setups if setup["short_name"] == "Mon PM")

    # The edit form sends seconds and both HH:MM and HH:MM:SS must keep working.
    await client.patch(
        f"/heats_setup/{monday['id']}",
        headers=ADMIN,
        json={"start_time": "18:00:00", "end_time": "19:00:00", "interval": 20, "max_athletes": 6},
    )
    generated = (await client.post("/heats/generate", headers=ADMIN, params=EVENT)).json()

    assert [(heat["start_time"], heat["max_athletes"]) for heat in generated if heat["short_name"] == "Mon PM"] == [
        ("2026-03-02T18:00:00", 6),
        ("2026-03-02T18:20:00", 6),
        ("2026-03-02T18:40:00", 6),
    ]


@pytest.mark.parametrize(
    ("user", "status"), [("other-gym-admin", 403), ("cfmf-member", 401), ("unverified-admin", 401)]
)
async def test_changing_heats_needs_an_admin_of_the_gym(
    client: AsyncClient, db_session: AsyncSession, user: str, status: int
) -> None:
    heat = make_heat("Fri AM", "07:00")
    db_session.add(heat)
    await db_session.commit()
    new_heat = {**EVENT, "short_name": "Fri AM", "start_time": "2026-02-27T08:00:00"}

    requests: list[tuple[str, str, dict[str, Any]]] = [
        ("POST", "/heats/generate", {"params": EVENT}),
        ("POST", "/heats/", {"json": new_heat}),
        ("PATCH", f"/heats/{EVENT_PATH}/2026-02-27T07:00:00", {"json": {"max_athletes": 1}}),
        ("DELETE", f"/heats/{EVENT_PATH}/2026-02-27T07:00:00", {}),
        ("DELETE", "/heats/bulk", {"params": EVENT}),
        ("POST", "/heats/toggle-locked", {"json": {"heat_id": str(heat.id), "locked": True}}),
        ("POST", "/heats/toggle-published", {"json": {"heat_id": str(heat.id), "published": True}}),
        ("GET", f"/heats_setup/affiliate/{AFFILIATE_ID}", {}),
    ]
    for method, url, extra in requests:
        response = await client.request(method, url, headers=as_user(user), **extra)
        assert response.status_code == status, (method, url)

    assert [row["start_time"] for row in (await client.get(f"/heats/filter/{EVENT_PATH}")).json()] == [
        "2026-02-27T07:00:00"
    ]


async def test_other_gyms_heats_are_out_of_reach(client: AsyncClient, db_session: AsyncSession) -> None:
    theirs = make_heat("Fri PM", "17:30", affiliate_id=OTHER_AFFILIATE_ID)
    db_session.add(theirs)
    await db_session.commit()

    response = await client.post(
        "/heats/toggle-locked", headers=ADMIN, json={"heat_id": str(theirs.id), "locked": True}
    )

    assert response.status_code == 403
