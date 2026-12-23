from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin.auth import verify_id_token

from app.database.dependencies import db_dependency
from app.exceptions import unauthorised_exception

from .affiliate_scope import as_int, claims_dict, enforce_admin_affiliate_scope, is_super_admin
from .models import FirebaseUser

firebase_bearer_scheme = HTTPBearer()
optional_firebase_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True, slots=True)
class AdminScope:
    """What an admin may see beyond the public: their own gym, or every gym for a super admin."""

    affiliate_id: int | None
    is_super_admin: bool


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


async def get_admin_scope(
    token: Annotated[HTTPAuthorizationCredentials | None, Depends(optional_firebase_bearer_scheme)],
) -> AdminScope | None:
    """Return the caller's admin scope, or None for members and visitors.

    For public routes that show admins more. A token that cannot be verified counts as no token,
    so that the public part of the answer never depends on being signed in properly.
    """
    if token is None:
        return None
    try:
        user_record = await get_firebase_user_from_token(token)
    except HTTPException:
        return None
    claims = claims_dict(user_record)
    super_admin = is_super_admin(claims)
    if not user_record.get("email_verified") or not (claims.get("admin") or super_admin):
        return None
    return AdminScope(affiliate_id=as_int(claims.get("affiliate_id")), is_super_admin=super_admin)


#
# Dependencies
#

verified_user_dependency = Annotated[FirebaseUser, Depends(get_verified_user)]
admin_user_dependency = Annotated[FirebaseUser, Depends(get_admin_user)]
admin_scope_dependency = Annotated[AdminScope | None, Depends(get_admin_scope)]
