"""In-memory SQLite sessions with the full application schema."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

# Importing the models registers their tables on Base.metadata.
import app.affiliate_config.models
import app.affiliate_config.tenants
import app.appreciation.models
import app.appreciation_status.models
import app.athlete.models
import app.athlete_prefs.models
import app.attendance.models
import app.cf_games.models
import app.events.models
import app.firebase_auth.models
import app.heat_assignments.models
import app.heats.models
import app.heats_setup.models
import app.home_blog.models
import app.individual_side_scores.models
import app.judge_availability.models
import app.judges.models
import app.preferred_athletes.models
import app.score.models
import app.sidescore.models  # noqa: F401
from app.database.base import Base


@asynccontextmanager
async def in_memory_session() -> AsyncGenerator[AsyncSession]:
    """Yield a session configured like the application's, on a private empty database."""
    # StaticPool keeps the single connection open; a second one would see an empty database.
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", poolclass=StaticPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_maker = async_sessionmaker(bind=engine, autocommit=False, expire_on_commit=False)
    async with session_maker() as session:
        yield session
    await engine.dispose()
