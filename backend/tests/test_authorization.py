"""Who may use each route.

Every route of the API must be listed here. Adding a route without deciding who may use it fails
test_every_route_is_listed, and the other tests try each route as every kind of caller.
"""

from collections.abc import AsyncIterator
from typing import Any
from unittest.mock import patch

import pytest
from fastapi.routing import APIRoute, iter_route_contexts
from firebase_admin.auth import UserNotFoundError
from httpx import AsyncClient, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.appreciation_status.models import AppreciationStatus
from app.events.models import Events
from app.heats_setup.models import HeatsSetup
from app.home_blog.models import HomeBlog
from app.individual_side_scores.models import IndividualSideScores
from app.main import app
from app.sidescore.models import SideScore
from tests.support.api import MEMBER_CROSSFIT_ID, api_client, as_user
from tests.support.cfmf import (
    AFFILIATE_ID,
    EVENT_START,
    ORDINAL,
    YEAR,
    make_assignment,
    make_athlete,
    make_availability,
    make_heat,
    make_judge,
    make_preferred_athlete,
    stable_id,
)

pytestmark = pytest.mark.anyio

DENIED = {401, 403}

# Anyone, without signing in. Leaderboards, scores, heats and team lists are public on purpose.
PUBLIC = {
    "GET /affiliate_config/by-host",
    "GET /affiliate_config/tenants",
    "GET /affiliate_config/{affiliate_id}/{year}/",
    "GET /athlete/detail",
    "GET /athlete/detail/all",
    "GET /athlete/list",
    "GET /athlete/summary",
    "GET /athlete/team_names",
    "GET /cfevents/",
    "GET /cfevents/all",
    "GET /cfgames/data/all",
    "GET /cfgames/data/{affiliate_id}/{year}/",
    "GET /health",
    "GET /heat_assignments/",  # Unpublished rows are only for admins of the gym.
    "GET /heat_assignments/{assignment_id}",
    "GET /heats/filter/{year}/{affiliate_id}/{ordinal}",
    "GET /home_blog/",
    "GET /manifest.webmanifest",
    "GET /score/individual",
    "GET /score/leaderboard",
    "GET /score/team",
    "POST /fireauth/signup",
}

# Anyone signed in with a verified email. Changes are limited to the caller's own data.
MEMBER = {
    "DELETE /appreciation/",
    "GET /appreciation/",
    "GET /appreciation/my-appreciation-text",
    "GET /appreciation_status/",
    "GET /athlete-prefs/me",
    "GET /athlete/me",
    "GET /heat_assignments/me-athlete",
    "GET /heat_assignments/me-judge",
    "GET /heats/{year}/{affiliate_id}/{ordinal}/{start_time}",
    "GET /judge-availability/",
    "GET /judge-availability/judge/{judge_id}",
    "GET /judge-availability/me",
    "GET /judge-availability/{availability_id}",
    "GET /judges/all",
    "GET /judges/judge/{judge_id}",
    "GET /judges/{affiliate_id}/crossfit_id/{crossfit_id}",
    "GET /score/me",
    "PATCH /judge-availability/me/{availability_id}",
    "POST /appreciation/",
    "POST /athlete-prefs/me",
}

# The maintenance scripts, with the X-API-KEY header.
API_KEY = {
    "POST /affiliate_config/initialize",
    "POST /athlete-prefs/initialize",
    "POST /cfevents/initialize",
    "POST /cfgames/apikey-manual-refresh",
    "POST /cfgames/apikey-refresh",
    "POST /fireauth/refresh_all",
    "POST /heats_setup/initialize",
    "POST /judges/initialize/{affiliate_id}",
    "POST /preferred_athletes/{affiliate_id}/initialize",
}

# The workouts are shared by every gym, so only a super admin may change them.
SUPER_ADMIN: dict[str, dict[str, Any]] = {
    "DELETE /cfevents/{year}/{ordinal}/": {},
    "PATCH /cfevents/{year}/{ordinal}/": {"json": {"event": "26.1a"}},
    "POST /cfevents/": {"json": {"year": YEAR, "ordinal": 9, "event": "26.9"}},
}

GYM = {"affiliate_id": AFFILIATE_ID, "year": YEAR}
EVENT = {**GYM, "ordinal": ORDINAL}
HEAT = make_heat("Fri PM", "17:30")
JUDGE = make_judge(5001)
SETUP = {"short_name": "Sat AM", "start_time": "06:00", "end_time": "08:00", "interval": 30}
PREFERRED = {"affiliate_id": AFFILIATE_ID, "crossfit_id": 1002, "name": "Athlete 1002", "start_time": "Sat 6AM"}
BLOG = {
    "title": "Heats are out",
    "subtitle": None,
    "content": "See you on Friday",
    "image_link": None,
    "action_link": None,
    "action_text": None,
}

# Admins of the gym that owns the data. Each entry is a request about CFMF's data.
ADMIN: dict[str, dict[str, Any]] = {
    "DELETE /appreciation_status/": {"json": EVENT},
    "DELETE /fireauth/user/{uid}": {},
    "DELETE /heat_assignments/{assignment_id}": {},
    "DELETE /heats/bulk": {"params": EVENT},
    "DELETE /heats/{year}/{affiliate_id}/{ordinal}/{start_time}": {},
    "DELETE /heats_setup/{heat_id}": {},
    "DELETE /home_blog/": {"params": {"_id": str(stable_id("blog"))}},
    "DELETE /individual_side_score/": {"params": {**EVENT, "crossfit_id": 1002}},
    "DELETE /judge-availability/{availability_id}": {},
    "DELETE /judges/{judge_id}": {},
    "DELETE /preferred_athletes/{affiliate_id}/{crossfit_id}": {},
    "DELETE /sidescore/{sidescore_id}": {},
    "GET /appreciation/all": {"params": EVENT},
    "GET /appreciation/counts": {"params": GYM},
    "GET /appreciation/detail": {"params": {**EVENT, "crossfit_id": 1002}},
    "GET /appreciation/results": {"params": EVENT},
    "GET /athlete-prefs/all": {"params": GYM},
    "GET /athlete-prefs/{crossfit_id}": {},
    "GET /attendance/": {"params": EVENT},
    "GET /fireauth/all": {},
    "GET /fireauth/athletes-not-signed-up": {"params": GYM},
    "GET /fireauth/user/{uid}": {},
    "GET /heat_assignments/heat-attendance": {"params": EVENT},
    "GET /heats_setup/": {},
    "GET /heats_setup/affiliate/{affiliate_id}": {},
    "GET /heats_setup/{heat_id}": {},
    "GET /individual_side_score/{affiliate_id}/{year}/": {},
    "GET /preferred_athletes/{affiliate_id}": {},
    "GET /preferred_athletes/{affiliate_id}/{crossfit_id}": {},
    "GET /sidescore/{affiliate_id}/{year}/": {},
    "PATCH /heat_assignments/{assignment_id}": {"json": {"is_locked": True}},
    "PATCH /heat_assignments/{assignment_id}/clear-athlete": {},
    "PATCH /heat_assignments/{assignment_id}/clear-judge": {},
    "PATCH /heats/{year}/{affiliate_id}/{ordinal}/{start_time}": {"json": {"max_athletes": 5}},
    "PATCH /heats_setup/{heat_id}": {"json": {"interval": 20}},
    "PATCH /home_blog/": {"params": {"_id": str(stable_id("blog"))}, "json": BLOG},
    "PATCH /judge-availability/{availability_id}": {"json": {"available": False}},
    "PATCH /judges/{judge_id}": {"json": {"preferred": True}},
    "PATCH /preferred_athletes/{affiliate_id}/{crossfit_id}": {"json": {"start_time": "Sat 7AM"}},
    "POST /affiliate_config/{affiliate_id}/{year}/reapply_age_categories": {},
    "POST /athlete-prefs/{crossfit_id}": {"json": [{"preference_nbr": 0, "preference": "Fri PM"}]},
    "POST /athlete/team/random_assign": {
        "json": {**GYM, "assign_from_team_name": "Nobody", "assign_to_team_names": ["Red"]}
    },
    "POST /attendance/apply": {"params": GYM},
    "POST /attendance/update": {"json": {"year": YEAR, "crossfit_id": 1002, "ordinal": ORDINAL, "attendance": True}},
    "POST /cfgames/admin-refresh": {"params": GYM},
    "POST /fireauth/change-admin/{uid}": {"params": {"admin": True}},
    "POST /heat_assignments/": {"json": {"heat_id": str(HEAT.id), "athlete_crossfit_id": 1002}},
    "POST /heat_assignments/assign-athletes": {"json": EVENT},
    "POST /heat_assignments/assign-judges": {"json": EVENT},
    "POST /heat_assignments/assign-random": {"json": EVENT},
    "POST /heat_assignments/delete-by-criteria": {"json": EVENT},
    "POST /heat_assignments/delete-unlocked": {"json": EVENT},
    "POST /heats/": {"json": {**EVENT, "short_name": "Fri AM", "start_time": "2026-02-27T07:00:00"}},
    "POST /heats/generate": {"params": EVENT},
    "POST /heats/toggle-locked": {"json": {"heat_id": str(HEAT.id), "locked": True}},
    "POST /heats/toggle-published": {"json": {"heat_id": str(HEAT.id), "published": True}},
    "POST /heats_setup/": {"json": {"affiliate_id": AFFILIATE_ID, **SETUP}},
    "POST /home_blog/": {"params": GYM, "json": BLOG},
    "POST /individual_side_score/": {"json": {**EVENT, "crossfit_id": 1003, "score_type": "rookie", "score": 15}},
    "POST /individual_side_score/apply": {"params": GYM},
    "POST /judge-availability/": {"json": {"judge_id": str(JUDGE.id), "time_slot": "Sat 6AM", "available": True}},
    "POST /judges/": {"json": {"affiliate_id": AFFILIATE_ID, "crossfit_id": 1002, "name": "Athlete 1002"}},
    "POST /preferred_athletes/": {"json": PREFERRED},
    "POST /sidescore/apply/{affiliate_id}/{year}": {},
    "POST /sidescore/{affiliate_id}/{year}/": {
        "params": {"ordinal": ORDINAL, "score_type": "spirit", "team_name": "Red", "score": 20}
    },
    "PUT /appreciation_status/": {"json": {**EVENT, "ordinal": 2}},
    "PUT /athlete/rename_teams": {"params": {**GYM, "old_team_name": "Red", "new_team_name": "Blue"}},
    "PUT /athlete/team/assign": {"params": {"crossfit_id": 1002, "year": YEAR, "team_name": "Red", "team_role": 1}},
}

# These lists leave out other gyms' records instead of refusing.
FILTERED_LISTS = {"GET /fireauth/all", "GET /heats_setup/"}
# These would reach Firebase or CrossFit once access is granted, so granting it is not tried.
CALLS_ANOTHER_SERVICE = {
    "DELETE /fireauth/user/{uid}",
    "GET /fireauth/all",
    "GET /fireauth/user/{uid}",
    "POST /cfgames/admin-refresh",
    "POST /fireauth/change-admin/{uid}",
}

PATH_VALUES = {
    "affiliate_id": AFFILIATE_ID,
    "year": YEAR,
    "ordinal": ORDINAL,
    "crossfit_id": 1002,
    "start_time": "2026-02-27T17:30:00",
    "uid": "cfmf-member",
    "assignment_id": make_assignment(HEAT, MEMBER_CROSSFIT_ID).id,
    "availability_id": make_availability(JUDGE, "Fri 5PM", available=True).id,
    "heat_id": stable_id("setup"),
    "judge_id": JUDGE.id,
    "sidescore_id": stable_id("sidescore"),
}


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[AsyncClient]:
    judge = make_judge(5001)
    for rows in (
        [make_heat("Fri PM", "17:30"), judge, *(make_athlete(n) for n in (MEMBER_CROSSFIT_ID, 1002, 1003))],
        [
            make_assignment(HEAT, MEMBER_CROSSFIT_ID),
            make_availability(judge, "Fri 5PM", available=True),
            make_preferred_athlete(1002, "Fri 6PM"),
            Events(year=YEAR, ordinal=ORDINAL, event="26.1", start_date=EVENT_START),
            HeatsSetup(id=stable_id("setup"), affiliate_id=AFFILIATE_ID, **SETUP | {"short_name": "Mon AM"}),
            HomeBlog(id=stable_id("blog"), **GYM, **BLOG),
            SideScore(id=stable_id("sidescore"), **EVENT, score_type="side_challenge", team_name="Red", score=30),
            IndividualSideScores(**EVENT, crossfit_id=1002, score_type="appreciation", score=15),
            AppreciationStatus(**EVENT),
        ],
    ):
        db_session.add_all(rows)
        await db_session.flush()
    no_such_user = UserNotFoundError("Not in Firebase")
    with patch("app.firebase_auth.affiliate_scope.fireauth.get_user", side_effect=no_such_user):
        async with api_client(db_session, app) as client:
            yield client


async def call(client: AsyncClient, route: str, token: str | None = None, **request: Any) -> Response:
    method, path = route.split(" ")
    headers = request.pop("headers", {}) | (as_user(token) if token else {})
    return await client.request(method, path.format(**PATH_VALUES), headers=headers, **request)


def test_every_route_is_listed() -> None:
    listed = [*PUBLIC, *MEMBER, *ADMIN, *SUPER_ADMIN, *API_KEY]
    routes = {
        f"{method} {context.path}"
        for context in iter_route_contexts(app.routes)
        if isinstance(context.original_route, APIRoute)
        for method in context.methods
    }

    assert sorted(listed) == sorted(set(listed)), "a route is listed twice"
    assert set(listed) == routes


@pytest.mark.parametrize("route", sorted(PUBLIC))
async def test_public_routes_need_no_sign_in(client: AsyncClient, route: str) -> None:
    assert (await call(client, route)).status_code not in DENIED


@pytest.mark.parametrize("route", sorted(MEMBER))
async def test_member_routes_need_a_verified_user(client: AsyncClient, route: str) -> None:
    for token in (None, "expired-token", "unverified-admin"):
        assert (await call(client, route, token)).status_code in DENIED, token
    assert (await call(client, route, "cfmf-member")).status_code not in DENIED


@pytest.mark.parametrize("route", sorted(ADMIN))
async def test_admin_routes_need_an_admin_of_the_gym(client: AsyncClient, route: str) -> None:
    request = ADMIN[route]
    for token in (None, "expired-token", "cfmf-member", "unverified-admin"):
        assert (await call(client, route, token, **request)).status_code in DENIED, token
    if route not in FILTERED_LISTS:
        assert (await call(client, route, "other-gym-admin", **request)).status_code == 403

    if route not in CALLS_ANOTHER_SERVICE:
        response = await call(client, route, "cfmf-admin", **request)
        assert response.is_success, response.text


async def test_heat_setups_of_other_gyms_are_left_out_of_the_list(client: AsyncClient) -> None:
    assert len((await call(client, "GET /heats_setup/", "cfmf-admin")).json()) == 1
    assert (await call(client, "GET /heats_setup/", "other-gym-admin")).json() == []
    assert len((await call(client, "GET /heats_setup/", "super-admin")).json()) == 1


@pytest.mark.parametrize("route", sorted(set(ADMIN) - CALLS_ANOTHER_SERVICE))
async def test_super_admins_may_act_for_any_gym(client: AsyncClient, route: str) -> None:
    response = await call(client, route, "super-admin", **ADMIN[route])

    assert response.is_success, response.text


@pytest.mark.parametrize("route", sorted(SUPER_ADMIN))
async def test_shared_workouts_need_a_super_admin(client: AsyncClient, route: str) -> None:
    request = SUPER_ADMIN[route]
    for token in (None, "cfmf-member", "cfmf-admin", "other-gym-admin"):
        assert (await call(client, route, token, **request)).status_code in DENIED, token
    assert (await call(client, route, "super-admin", **request)).is_success


@pytest.mark.parametrize("route", sorted(API_KEY))
async def test_maintenance_routes_need_the_api_key(client: AsyncClient, route: str) -> None:
    for headers in ({}, {"X-API-KEY": "wrong"}, {"X-API-KEY": ""}):
        assert (await call(client, route, headers=headers)).status_code in DENIED, headers
        assert (await call(client, route, "super-admin", headers=headers)).status_code in DENIED, headers


async def test_the_right_api_key_is_accepted(client: AsyncClient) -> None:
    response = await call(client, "POST /cfevents/initialize", headers={"X-API-KEY": "test-admin-api-key"})

    assert response.status_code == 201
