import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

import firebase_admin
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.affiliate_config.tenants import AffiliateTenant as _AffiliateTenant  # noqa: F401  registers the table
from app.affiliate_config.tenants import seed_affiliate_tenants
from app.affiliate_config.views import affiliate_config_router, manifest_router
from app.appreciation.views import appreciation_router
from app.appreciation_status.views import appreciation_open_router
from app.athlete.views import athlete_router
from app.athlete_prefs.views import athlete_prefs_router
from app.attendance.views import attendance_router
from app.cf_games.views import cf_games_router
from app.database.base import Base
from app.database.bootstrap import ensure_affiliate_config_age_category_rules
from app.database.core import session_manager
from app.events.views import cf_events_router
from app.firebase_auth.views import firebase_auth_router
from app.heat_assignments.views import heat_assignments_router
from app.heats.views import heats_router
from app.heats_setup.views import heats_setup_router
from app.home_blog.views import home_blog_router
from app.individual_side_scores.views import individual_side_score_router
from app.judge_availability.views import judge_availability_router
from app.judges.views import judges_router
from app.preferred_athletes.views import preferred_athletes_router
from app.score.views import score_router
from app.settings import auth_settings, env_settings, url_settings
from app.sidescore.views import sidescore_router

log = logging.getLogger("uvicorn.error")

RESET_DB = False

cred = firebase_admin.credentials.Certificate("firebase_service_account_key.json")
default_app = firebase_admin.initialize_app(credential=cred)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator:
    # Run pre-load stuff
    if RESET_DB:
        async with session_manager.connect() as conn:
            await conn.run_sync(Base.metadata.drop_all)
            await conn.run_sync(Base.metadata.create_all)
    else:
        async with session_manager.connect() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await ensure_affiliate_config_age_category_rules(conn)

    async with session_manager.session() as session:
        await seed_affiliate_tenants(session)

    yield


ENVIRONMENT = env_settings.environment
DEV_ENVIRONMENTS = {"local", "dev", "test"}
DEFAULT_ADMIN_API_KEY = "secret"


def ensure_admin_api_key_configured() -> None:
    """Refuse to start outside development while the admin API key is unset or default."""
    if ENVIRONMENT in DEV_ENVIRONMENTS:
        return
    if auth_settings.admin_api_key.strip() in {"", DEFAULT_ADMIN_API_KEY}:
        raise RuntimeError(
            "ADMIN_API_KEY must be set to a non-default value when ENVIRONMENT is not a development environment."
        )


ensure_admin_api_key_configured()

app_configs: dict[str, Any] = {
    "debug": ENVIRONMENT in DEV_ENVIRONMENTS,
    "title": "CF Games Community Cup API",
    "lifespan": lifespan,
}
if ENVIRONMENT not in DEV_ENVIRONMENTS:
    app_configs["openapi_url"] = None

app = FastAPI(**app_configs)

app.include_router(cf_events_router)
app.include_router(cf_games_router)
app.include_router(firebase_auth_router)
app.include_router(athlete_router)
app.include_router(score_router)
app.include_router(attendance_router)
app.include_router(individual_side_score_router)
app.include_router(appreciation_router)
app.include_router(appreciation_open_router)
app.include_router(sidescore_router)
app.include_router(athlete_prefs_router)
app.include_router(judges_router)
app.include_router(judge_availability_router)
app.include_router(preferred_athletes_router)
app.include_router(heats_router)
app.include_router(heats_setup_router)
app.include_router(heat_assignments_router)
app.include_router(home_blog_router)
app.include_router(affiliate_config_router)
app.include_router(manifest_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        url_settings.frontend_url,
        "http://localhost:8100",
        "http://127.0.0.1:8100",
        "http://localhost:4200",
        "http://127.0.0.1:4200",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=5)


@app.get("/health", tags=["health"])
async def health_check() -> dict:
    return {"status": "Ok"}


if __name__ == "__main__":
    uvicorn.run(app, host="localhost", port=8000)
