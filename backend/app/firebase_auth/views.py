import logging

from fastapi import APIRouter, Request, status
from fastapi.concurrency import run_in_threadpool
from firebase_admin import auth as fireauth
from firebase_admin.auth import ListUsersPage, UserRecord
from firebase_admin.exceptions import FirebaseError
from sqlalchemy import func, select

from app.affiliate_config.models import AffiliateConfig
from app.apikey_auth.dependencies import api_key_admin_dependency
from app.athlete.models import Athlete
from app.database.dependencies import db_dependency
from app.settings import admin_user_settings

from .affiliate_scope import as_int, claims_dict
from .dependencies import admin_user_dependency
from .exceptions import already_assigned_exception, firebase_error, invalid_input_exception
from .models import FirebaseUser
from .schemas import AthleteNotSignedUp, CreateUser, FirebaseCustomClaims, FirebaseUserRecord
from .service import get_db_athletes_not_signed_up

log = logging.getLogger("uvicorn.error")

firebase_auth_router = APIRouter(prefix="/fireauth", tags=["fireauth"])


@firebase_auth_router.post("/signup", status_code=status.HTTP_201_CREATED)
async def create_user(
    db_session: db_dependency,
    user_info: CreateUser,
) -> None:
    signup_year = await db_session.scalar(
        select(func.max(AffiliateConfig.year)).where(AffiliateConfig.affiliate_id == user_info.affiliate_id)
    )
    if signup_year is None:
        signup_year = await db_session.scalar(
            select(func.max(Athlete.year)).where(Athlete.affiliate_id == user_info.affiliate_id)
        )

    athlete = None
    if signup_year is not None:
        athlete = await Athlete.find(
            async_session=db_session,
            crossfit_id=user_info.crossfit_id,
            affiliate_id=user_info.affiliate_id,
            year=signup_year,
        )
    if athlete is None:
        raise invalid_input_exception("Athlete was not found for this affiliate and year")

    athlete_assigned = await FirebaseUser.find(async_session=db_session, crossfit_id=user_info.crossfit_id)
    if athlete_assigned:
        raise already_assigned_exception()

    affiliate_name = athlete.affiliate_name

    try:
        user: UserRecord = await run_in_threadpool(
            fireauth.create_user,
            email=user_info.email,
            password=user_info.password,
            display_name=user_info.display_name,
        )
    except ValueError as e:
        msg = "Value error - Invalid user inputs"
        raise invalid_input_exception(msg) from e
    except FirebaseError as e:
        raise firebase_error(e) from e

    user_custom_claims = FirebaseCustomClaims(
        crossfit_id=user_info.crossfit_id,
        affiliate_id=user_info.affiliate_id,
        affiliate_name=affiliate_name,
    )

    if user.email == admin_user_settings.admin_user_email:
        user_custom_claims.admin = True
        user_custom_claims.super_admin = True
    else:
        user_custom_claims.admin = False
        user_custom_claims.super_admin = False

    try:
        await run_in_threadpool(
            fireauth.set_custom_user_claims,
            uid=user.uid,
            custom_claims=user_custom_claims.model_dump_json(),
        )
    except ValueError as e:
        msg = "Invalid UID for custom claims"
        raise invalid_input_exception(msg) from e
    except FirebaseError as e:
        raise firebase_error(e) from e

    firebase_user = FirebaseUser(
        email=user_info.email,
        uid=user.uid,
        crossfit_id=user_info.crossfit_id,
        affiliate_id=user_info.affiliate_id,
        affiliate_name=affiliate_name,
    )
    db_session.add(firebase_user)
    await db_session.commit()


@firebase_auth_router.post("/change-admin/{uid}", status_code=status.HTTP_202_ACCEPTED)
async def update_user_admin_rights(
    _: admin_user_dependency,
    uid: str,
    admin: bool,  # noqa: FBT001
) -> None:
    user: UserRecord = await run_in_threadpool(fireauth.get_user, uid=uid)
    claims = user.custom_claims or {}
    validated_claims = FirebaseCustomClaims.model_validate(claims)
    validated_claims.admin = admin

    await run_in_threadpool(
        fireauth.set_custom_user_claims,
        uid=user.uid,
        custom_claims=validated_claims.model_dump_json(),
    )


@firebase_auth_router.get("/user/{uid}", status_code=status.HTTP_200_OK, response_model=FirebaseUserRecord)
async def get_user_info(
    _: admin_user_dependency,
    uid: str,
) -> UserRecord:
    return await run_in_threadpool(fireauth.get_user, uid)


@firebase_auth_router.delete("/user/{uid}", status_code=status.HTTP_202_ACCEPTED)
async def delete_user(
    _: admin_user_dependency,
    db_session: db_dependency,
    uid: str,
) -> None:
    await run_in_threadpool(fireauth.delete_user, uid)
    user = await FirebaseUser.find(async_session=db_session, uid=uid)
    if user:
        await user.delete(async_session=db_session)


@firebase_auth_router.get("/all", status_code=status.HTTP_200_OK, response_model=list[FirebaseUserRecord])
async def get_all_users(
    request: Request,
    _: admin_user_dependency,
) -> list[UserRecord]:
    users = await run_in_threadpool(_list_all_firebase_users)
    if getattr(request.state, "is_super_admin", False):
        return users

    affiliate_id = getattr(request.state, "admin_affiliate_id", None)
    return [user for user in users if _user_affiliate_id(user) == affiliate_id and affiliate_id is not None]


def _list_all_firebase_users() -> list[UserRecord]:
    # iterate_all() requests each following page, so the whole listing stays in the thread.
    page: ListUsersPage = fireauth.list_users()
    return list(page.iterate_all())


def _user_affiliate_id(user: UserRecord) -> int | None:
    return as_int(claims_dict(user.custom_claims).get("affiliate_id"))


@firebase_auth_router.post("/refresh_all", status_code=status.HTTP_200_OK)
async def refresh_all_firebase_userdata(
    _: api_key_admin_dependency,
    db_session: db_dependency,
) -> None:
    user_list = await run_in_threadpool(_list_all_firebase_users)

    await FirebaseUser.delete_all(async_session=db_session)

    for user in user_list:
        if user.custom_claims:
            firebase_user = FirebaseUser(
                email=user.email,
                uid=user.uid,
                crossfit_id=user.custom_claims["crossfit_id"],
                affiliate_id=user.custom_claims["affiliate_id"],
                affiliate_name=user.custom_claims["affiliate_name"],
            )
            db_session.add(firebase_user)

    await db_session.commit()


@firebase_auth_router.get(
    "/athletes-not-signed-up",
    status_code=status.HTTP_200_OK,
    response_model=list[AthleteNotSignedUp],
)
async def get_athletes_not_signed_up(
    _: admin_user_dependency,
    db_session: db_dependency,
    affiliate_id: int,
    year: int,
) -> list[Athlete]:
    return await get_db_athletes_not_signed_up(db_session, affiliate_id, year)
