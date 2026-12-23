"""An HTTP client for the API with Firebase replaced by a fixed set of users.

Only Google's check of the token is faked. All of the API's own checks run as they do in production.
"""

from collections.abc import AsyncGenerator, Iterable
from contextlib import asynccontextmanager
from typing import Any
from unittest.mock import patch

from fastapi import APIRouter, FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.core import get_async_session
from app.firebase_auth.models import FirebaseUser

from .cfmf import AFFILIATE_ID, OTHER_AFFILIATE_ID, stable_id

MEMBER_CROSSFIT_ID = 1001

# Token -> Firebase claims. Each user also gets a FirebaseUser row.
USERS = {
    "cfmf-admin": {"affiliate_id": AFFILIATE_ID, "crossfit_id": 1900, "admin": True},
    "cfmf-member": {"affiliate_id": AFFILIATE_ID, "crossfit_id": MEMBER_CROSSFIT_ID, "admin": False},
    "other-gym-admin": {"affiliate_id": OTHER_AFFILIATE_ID, "crossfit_id": 1901, "admin": True},
    "super-admin": {"affiliate_id": OTHER_AFFILIATE_ID, "crossfit_id": 1902, "admin": True, "super_admin": True},
    "unverified-admin": {
        "affiliate_id": AFFILIATE_ID,
        "crossfit_id": 1903,
        "admin": True,
        "email_verified": False,
    },
}


def as_user(token: str) -> dict[str, str]:
    """Return request headers for one of USERS."""
    return {"Authorization": f"Bearer {token}"}


def _fake_verify_id_token(token: str, **_: Any) -> dict:
    if token not in USERS:
        msg = "Invalid token"
        raise ValueError(msg)
    return {"uid": token, "email_verified": True, **USERS[token]}


@asynccontextmanager
async def api_client(
    session: AsyncSession, api: FastAPI | Iterable[APIRouter]
) -> AsyncGenerator[AsyncClient]:
    """Serve an app, or just some routers, from the given session.

    It commits after each request, as the app does.
    """
    session.add_all(
        FirebaseUser(
            id=stable_id("firebase", uid),
            email=f"{uid}@example.com",
            uid=uid,
            crossfit_id=claims["crossfit_id"],
            affiliate_id=claims["affiliate_id"],
            affiliate_name="Test gym",
        )
        for uid, claims in USERS.items()
    )
    await session.commit()

    async def use_session() -> AsyncGenerator[AsyncSession]:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise

    if not isinstance(api, FastAPI):
        routers, api = api, FastAPI()
        for router in routers:
            api.include_router(router)
    api.dependency_overrides[get_async_session] = use_session

    # Unhandled errors become 500 responses, as they do behind uvicorn.
    transport = ASGITransport(app=api, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        with patch("app.firebase_auth.dependencies.verify_id_token", _fake_verify_id_token):
            yield client
