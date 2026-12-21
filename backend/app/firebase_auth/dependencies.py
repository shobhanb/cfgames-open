from typing import Annotated

from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin.auth import verify_id_token

from app.database.dependencies import db_dependency
from app.exceptions import unauthorised_exception

from .affiliate_scope import claims_dict, enforce_admin_affiliate_scope, is_super_admin
from .models import FirebaseUser

firebase_bearer_scheme = HTTPBearer()


async def get_firebase_user_from_token(
    token: Annotated[HTTPAuthorizationCredentials, Depends(firebase_bearer_scheme)],
) -> dict:
    try:
        return await run_in_threadpool(
            verify_id_token, token.credentials, clock_skew_seconds=10
        )
    except Exception as e:
        raise unauthorised_exception() from e


async def get_verified_user(
    user_record: Annotated[dict, Depends(get_firebase_user_from_token)],
    db_session: db_dependency,
) -> FirebaseUser:
    if user_record.get("email_verified"):
        return await FirebaseUser.find_or_raise(async_session=db_session, uid=user_record.get("uid"))
    raise unauthorised_exception()


async def get_admin_user(
    request: Request,
    user_record: Annotated[dict, Depends(get_firebase_user_from_token)],
    db_session: db_dependency,
) -> FirebaseUser:
    claims = claims_dict(user_record)
    is_admin = bool(claims.get("admin")) or is_super_admin(claims)
    if is_admin and user_record.get("email_verified"):
        admin_user = await FirebaseUser.find_or_raise(async_session=db_session, uid=user_record.get("uid"))
        await enforce_admin_affiliate_scope(
            request=request,
            user_record=user_record,
            db_user=admin_user,
            db_session=db_session,
        )
        return admin_user
    raise unauthorised_exception()


#
# Dependencies
#

verified_user_dependency = Annotated[FirebaseUser, Depends(get_verified_user)]
admin_user_dependency = Annotated[FirebaseUser, Depends(get_admin_user)]
