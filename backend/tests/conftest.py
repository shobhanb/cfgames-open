"""Shared fixtures.

Nothing here reads the real .env, database.db or Firebase key: settings come from the
environment variables below, and every test gets its own in-memory SQLite database.
"""

import os

# app.settings reads the environment before .env, so these must be set before any app import.
os.environ["ENVIRONMENT"] = "test"
os.environ["DB_URL"] = "sqlite+aiosqlite:///:memory:"
os.environ["ADMIN_API_KEY"] = "test-admin-api-key"
os.environ["ADMIN_USER_EMAIL"] = "admin@example.com"

from collections.abc import AsyncIterator

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from tests.support.database import in_memory_session


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def db_session() -> AsyncIterator[AsyncSession]:
    async with in_memory_session() as session:
        yield session
