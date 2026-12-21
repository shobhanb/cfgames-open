import json
from typing import Any
from uuid import UUID

from fastapi import HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool
from firebase_admin import auth as fireauth
from firebase_admin.auth import UserNotFoundError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.athlete.models import Athlete
from app.heat_assignments.models import HeatAssignments
from app.heats.models import Heats
from app.heats_setup.models import HeatsSetup
from app.home_blog.models import HomeBlog
from app.judge_availability.models import JudgeAvailability
from app.judges.models import Judges
from app.sidescore.models import SideScore

from .models import FirebaseUser

FORBIDDEN_DETAIL = "You do not have permission to perform this action for this gym."

# Shared CrossFit Open events are used by every gym, so only a super admin may change them.
SUPER_ADMIN_ONLY_ROUTES = {
    ("POST", "/cfevents/"),
    ("PATCH", "/cfevents/{year}/{ordinal}/"),
    ("DELETE", "/cfevents/{year}/{ordinal}/"),
}

# These list routes return every gym's records, so the endpoint filters the response.
FILTERED_LIST_ROUTES = {
    ("GET", "/fireauth/all"),
    ("GET", "/heats_setup/"),
}

USER_ROUTES = {
    ("POST", "/fireauth/change-admin/{uid}"),
    ("GET", "/fireauth/user/{uid}"),
    ("DELETE", "/fireauth/user/{uid}"),
}

USER_MUTATION_ROUTES = {
    ("POST", "/fireauth/change-admin/{uid}"),
    ("DELETE", "/fireauth/user/{uid}"),
}


def forbidden_exception() -> HTTPException:
    return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=FORBIDDEN_DETAIL)


def as_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def as_uuid(value: Any) -> UUID | None:
    if value is None:
        return None
    if isinstance(value, UUID):
        return value
    try:
        return UUID(str(value))
    except (TypeError, ValueError, AttributeError):
        return None


def claims_dict(claims: Any) -> dict[str, Any]:
    if isinstance(claims, dict):
        return claims
    if isinstance(claims, str):
        try:
            parsed = json.loads(claims)
        except json.JSONDecodeError:
            return {}
        if isinstance(parsed, dict):
            return parsed
    return {}


def is_super_admin(claims: dict[str, Any]) -> bool:
    return claims.get("super_admin") is True


def collect_values(data: Any, key: str, found: list[Any]) -> None:
    if isinstance(data, dict):
        for name, value in data.items():
            if name == key:
                found.append(value)
            else:
                collect_values(value, key, found)
    elif isinstance(data, list):
        for item in data:
            collect_values(item, key, found)


async def read_json_body(request: Request) -> Any:
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return None
    body = await request.body()
    if not body:
        return None
    try:
        return json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


def route_key(request: Request) -> tuple[str, str]:
    route = request.scope.get("route")
    path = getattr(route, "path", request.url.path)
    return request.method, path


async def affiliate_for_record(
    db_session: AsyncSession,
    model: Any,
    record_id: Any,
) -> tuple[bool, int | None]:
    """Return whether the record exists and the affiliate that owns it."""
    parsed_id = as_uuid(record_id)
    if parsed_id is None:
        return False, None
    record = await db_session.get(model, parsed_id)
    if record is None:
        return False, None
    return True, as_int(getattr(record, "affiliate_id", None))


async def athlete_affiliate(
    db_session: AsyncSession,
    crossfit_id: Any,
    year: int | None,
) -> int | None:
    parsed_id = as_int(crossfit_id)
    if parsed_id is None:
        return None

    stmt = select(Athlete.affiliate_id, Athlete.year).where(
        Athlete.crossfit_id == parsed_id
    )
    if year is not None:
        stmt = stmt.where(Athlete.year == year)
    rows = (await db_session.execute(stmt)).all()
    if rows:
        latest = max(rows, key=lambda row: row.year)
        return as_int(latest.affiliate_id)

    if year is not None:
        stmt = select(Athlete.affiliate_id, Athlete.year).where(
            Athlete.crossfit_id == parsed_id
        )
        rows = (await db_session.execute(stmt)).all()
        if rows:
            latest = max(rows, key=lambda row: row.year)
            return as_int(latest.affiliate_id)

    user = await FirebaseUser.find(async_session=db_session, crossfit_id=parsed_id)
    if user is not None:
        return as_int(user.affiliate_id)
    return None


async def judge_affiliate_by_crossfit_id(
    db_session: AsyncSession, crossfit_id: Any
) -> int | None:
    parsed_id = as_int(crossfit_id)
    if parsed_id is None:
        return None
    judge = await Judges.find(async_session=db_session, crossfit_id=parsed_id)
    if judge is not None:
        return as_int(judge.affiliate_id)
    return None


async def heat_owner(
    db_session: AsyncSession, heat_id: Any
) -> tuple[bool, int | None, int | None]:
    parsed_id = as_uuid(heat_id)
    if parsed_id is None:
        return False, None, None
    heat = await db_session.get(Heats, parsed_id)
    if heat is None:
        return False, None, None
    return True, as_int(heat.affiliate_id), as_int(heat.year)


async def assignment_owner(
    db_session: AsyncSession,
    assignment_id: Any,
) -> tuple[bool, int | None, int | None]:
    parsed_id = as_uuid(assignment_id)
    if parsed_id is None:
        return False, None, None
    assignment = await db_session.get(HeatAssignments, parsed_id)
    if assignment is None:
        return False, None, None
    return await heat_owner(db_session, assignment.heat_id)


async def availability_owner(
    db_session: AsyncSession, availability_id: Any
) -> tuple[bool, int | None]:
    parsed_id = as_uuid(availability_id)
    if parsed_id is None:
        return False, None
    availability = await db_session.get(JudgeAvailability, parsed_id)
    if availability is None:
        return False, None
    return await affiliate_for_record(db_session, Judges, availability.judge_id)


def first_value(values: list[Any]) -> Any:
    for value in values:
        if value is not None:
            return value
    return None


async def target_user_affiliates(
    db_session: AsyncSession,
    uid: str,
) -> tuple[bool, set[int], bool]:
    """Return whether the user exists, its affiliate IDs, and whether it is a super admin."""
    affiliates: set[int] = set()
    exists = False
    super_admin = False

    try:
        firebase_user = await run_in_threadpool(fireauth.get_user, uid)
    except UserNotFoundError:
        firebase_user = None

    if firebase_user is not None:
        exists = True
        claims = claims_dict(firebase_user.custom_claims)
        affiliate_id = as_int(claims.get("affiliate_id"))
        if affiliate_id is not None:
            affiliates.add(affiliate_id)
        super_admin = is_super_admin(claims)

    db_user = await FirebaseUser.find(async_session=db_session, uid=uid)
    if db_user is not None:
        exists = True
        affiliate_id = as_int(db_user.affiliate_id)
        if affiliate_id is not None:
            affiliates.add(affiliate_id)

    return exists, affiliates, super_admin


class ScopeCheck:
    def __init__(self, caller_affiliate_id: int | None) -> None:
        self.caller_affiliate_id = caller_affiliate_id
        self.targets: set[int] = set()
        self.identified = False
        self.unresolved_existing_target = False

    def add(self, affiliate_id: int | None) -> None:
        self.identified = True
        if affiliate_id is None:
            self.unresolved_existing_target = True
        else:
            self.targets.add(affiliate_id)

    def allowed(self) -> bool:
        if self.caller_affiliate_id is None:
            return False
        if self.unresolved_existing_target:
            return False
        return all(target == self.caller_affiliate_id for target in self.targets)


async def enforce_admin_affiliate_scope(
    request: Request,
    user_record: dict[str, Any],
    db_user: FirebaseUser,
    db_session: AsyncSession,
) -> None:
    claims = claims_dict(user_record)
    super_admin = is_super_admin(claims)
    caller_affiliate_id = as_int(claims.get("affiliate_id"))
    if caller_affiliate_id is None:
        caller_affiliate_id = as_int(db_user.affiliate_id)

    request.state.is_super_admin = super_admin
    request.state.admin_affiliate_id = caller_affiliate_id

    if super_admin:
        return

    key = route_key(request)
    if key in SUPER_ADMIN_ONLY_ROUTES:
        raise forbidden_exception()
    if key in FILTERED_LIST_ROUTES:
        return

    path_params = request.path_params
    query_items = request.query_params.multi_items()
    body = await read_json_body(request)

    check = ScopeCheck(caller_affiliate_id)

    explicit_affiliates: list[Any] = []
    if "affiliate_id" in path_params:
        explicit_affiliates.append(path_params["affiliate_id"])
    explicit_affiliates.extend(
        value for name, value in query_items if name == "affiliate_id"
    )
    collect_values(body, "affiliate_id", explicit_affiliates)
    for value in explicit_affiliates:
        if value is None:
            continue
        parsed = as_int(value)
        if parsed is None:
            # Invalid values are rejected by request validation before the handler runs.
            continue
        check.add(parsed)

    years: list[Any] = []
    if "year" in path_params:
        years.append(path_params["year"])
    years.extend(value for name, value in query_items if name == "year")
    collect_values(body, "year", years)
    year = as_int(first_value(years))

    method, path = key

    if key in USER_ROUTES:
        uid = str(path_params.get("uid", ""))
        exists, affiliates, target_super_admin = await target_user_affiliates(
            db_session, uid
        )
        if exists:
            check.identified = True
            if not affiliates:
                check.unresolved_existing_target = True
            check.targets.update(affiliates)
            if target_super_admin and key in USER_MUTATION_ROUTES:
                raise forbidden_exception()

    elif (method, path) == ("PUT", "/athlete/team/assign"):
        crossfit_id = first_value(
            [value for name, value in query_items if name == "crossfit_id"]
        )
        affiliate_id = await athlete_affiliate(db_session, crossfit_id, year)
        if affiliate_id is not None:
            check.add(affiliate_id)
        else:
            check.identified = True

    elif path == "/athlete-prefs/{crossfit_id}" and method in {"GET", "POST"}:
        affiliate_id = await athlete_affiliate(
            db_session, path_params.get("crossfit_id"), None
        )
        if affiliate_id is None:
            affiliate_id = await judge_affiliate_by_crossfit_id(
                db_session, path_params.get("crossfit_id")
            )
        if affiliate_id is not None:
            check.add(affiliate_id)
        else:
            check.identified = True

    elif path == "/home_blog/" and method in {"PATCH", "DELETE"}:
        blog_id = first_value([value for name, value in query_items if name == "_id"])
        exists, affiliate_id = await affiliate_for_record(db_session, HomeBlog, blog_id)
        if exists:
            check.add(affiliate_id)

    elif path == "/heats_setup/{heat_id}" and method in {"GET", "PATCH", "DELETE"}:
        exists, affiliate_id = await affiliate_for_record(
            db_session, HeatsSetup, path_params.get("heat_id")
        )
        if exists:
            check.add(affiliate_id)

    elif path == "/judges/{judge_id}" and method in {"PATCH", "DELETE"}:
        exists, affiliate_id = await affiliate_for_record(
            db_session, Judges, path_params.get("judge_id")
        )
        if exists:
            check.add(affiliate_id)

    elif path == "/sidescore/{sidescore_id}" and method == "DELETE":
        exists, affiliate_id = await affiliate_for_record(
            db_session, SideScore, path_params.get("sidescore_id")
        )
        if exists:
            check.add(affiliate_id)

    elif (
        path in {"/heats/toggle-published", "/heats/toggle-locked"} and method == "POST"
    ):
        heat_ids: list[Any] = []
        collect_values(body, "heat_id", heat_ids)
        for heat_id in heat_ids:
            exists, affiliate_id, _ = await heat_owner(db_session, heat_id)
            if exists:
                check.add(affiliate_id)

    elif (
        path.startswith("/heat_assignments/")
        and method in {"PATCH", "DELETE"}
        and "assignment_id" in path_params
    ):
        exists, affiliate_id, assignment_year = await assignment_owner(
            db_session, path_params.get("assignment_id")
        )
        if exists:
            check.add(affiliate_id)
            if year is None:
                year = assignment_year

    elif path == "/judge-availability/{availability_id}" and method in {
        "PATCH",
        "DELETE",
    }:
        exists, affiliate_id = await availability_owner(
            db_session, path_params.get("availability_id")
        )
        if exists:
            check.add(affiliate_id)

    # Records referenced from the request must belong to the same gym as well.
    heat_ids = []
    collect_values(body, "heat_id", heat_ids)
    heat_year = year
    for heat_id in heat_ids:
        if path in {"/heats/toggle-published", "/heats/toggle-locked"}:
            continue
        exists, affiliate_id, owner_year = await heat_owner(db_session, heat_id)
        if exists:
            check.add(affiliate_id)
            if heat_year is None:
                heat_year = owner_year

    judge_ids = []
    collect_values(body, "judge_id", judge_ids)
    for judge_id in judge_ids:
        exists, affiliate_id = await affiliate_for_record(db_session, Judges, judge_id)
        if exists:
            check.add(affiliate_id)

    person_ids: list[tuple[Any, bool]] = []
    for field in ("athlete_crossfit_id",):
        values: list[Any] = []
        collect_values(body, field, values)
        person_ids.extend((value, False) for value in values)
    for field in ("judge_crossfit_id",):
        values = []
        collect_values(body, field, values)
        person_ids.extend((value, True) for value in values)

    crossfit_values: list[Any] = []
    if path in {
        "/attendance/update",
        "/individual_side_score/",
        "/judges/",
        "/judges/{judge_id}",
        "/preferred_athletes/",
        "/preferred_athletes/{affiliate_id}/{crossfit_id}",
        "/appreciation/detail",
    }:
        if "crossfit_id" in path_params:
            crossfit_values.append(path_params["crossfit_id"])
        crossfit_values.extend(
            value for name, value in query_items if name == "crossfit_id"
        )
        collect_values(body, "crossfit_id", crossfit_values)
    person_ids.extend((value, path.startswith("/judges")) for value in crossfit_values)

    for person_id, is_judge in person_ids:
        if person_id is None or as_int(person_id) in {None, 0}:
            continue
        affiliate_id = None
        if is_judge:
            affiliate_id = await judge_affiliate_by_crossfit_id(db_session, person_id)
        if affiliate_id is None:
            affiliate_id = await athlete_affiliate(db_session, person_id, heat_year)
        if affiliate_id is not None:
            check.add(affiliate_id)

    if not check.identified:
        # A missing resource is left to the endpoint, which returns its normal not-found response.
        # Routes that name no resource and no affiliate must not be available across gyms.
        if _route_can_reference_missing_resource(
            method, path, path_params, query_items, body
        ):
            return
        raise forbidden_exception()

    if not check.allowed():
        raise forbidden_exception()


def _route_can_reference_missing_resource(
    method: str,
    path: str,
    path_params: dict[str, Any],
    query_items: list[tuple[str, str]],
    body: Any,
) -> bool:
    if (method, path) in USER_ROUTES:
        return True
    resource_params = {
        "heat_id",
        "judge_id",
        "assignment_id",
        "availability_id",
        "sidescore_id",
        "crossfit_id",
        "_id",
    }
    if resource_params.intersection(path_params):
        return True
    if any(name in resource_params for name, _ in query_items):
        return True
    referenced: list[Any] = []
    for name in ("heat_id", "judge_id"):
        collect_values(body, name, referenced)
    return bool(referenced)
