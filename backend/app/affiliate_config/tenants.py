"""Tenant registry: hostname to affiliate, name, active year and PWA branding."""

from __future__ import annotations

from sqlalchemy import Integer, String, UniqueConstraint, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.athlete.models import Athlete
from app.database.base import Base

from .models import AffiliateConfig

DEFAULT_SUBDOMAIN = "cfmf"
DEFAULT_YEAR = 2026
LOCAL_HOSTS = {"localhost", "127.0.0.1", "0.0.0.0", "::1"}

THEME_COLOR = "#2b4c6f"
BACKGROUND_COLOR = "#f2f2f7"

# Seeded once. Later edits in the database are kept.
TENANT_DEFAULTS: list[dict] = [
    {
        "subdomain": "cfmf",
        "affiliate_id": 31316,
        "affiliate_name": "Crossfit Monkey Flag",
        "manifest_name": "CFMF Games",
        "manifest_id": "cfmf-cfgames-open",
        "manifest_description": "Crossfit MonkeyFlag Community Cup",
    },
    {
        "subdomain": "enduro",
        "affiliate_id": 2539,
        "affiliate_name": "Crossfit Enduro",
        "manifest_name": "CF Enduro Games",
        "manifest_id": "cfenduro-cfgames-open",
        "manifest_description": "Crossfit Enduro Community Cup",
    },
    {
        "subdomain": "itcf",
        "affiliate_id": 22847,
        "affiliate_name": "I Think Crossfit",
        "manifest_name": "ITCF Games",
        "manifest_id": "itcf-cfgames-open",
        "manifest_description": "I Think Crossfit Community Cup",
    },
    {
        "subdomain": "9one",
        "affiliate_id": 29255,
        "affiliate_name": "Crossfit 9 One",
        "manifest_name": "CF 9One Games",
        "manifest_id": "9one-cfgames-open",
        "manifest_description": "Crossfit 9 One Community Cup",
    },
    {
        "subdomain": "kaali",
        "affiliate_id": 27414,
        "affiliate_name": "Crossfit Kaali",
        "manifest_name": "CF Kaali Games",
        "manifest_id": "kaali-cfgames-open",
        "manifest_description": "Crossfit Kaali Community Cup",
    },
    {
        "subdomain": "blackfire",
        "affiliate_id": 13774,
        "affiliate_name": "Crossfit Blackfire",
        "manifest_name": "CF Blackfire Games",
        "manifest_id": "blackfire-cfgames-open",
        "manifest_description": "Crossfit Blackfire Community Cup",
    },
]


class AffiliateTenant(Base):
    __table_args__ = (
        UniqueConstraint("subdomain"),
        UniqueConstraint("affiliate_id"),
    )

    subdomain: Mapped[str] = mapped_column(String, nullable=False)
    affiliate_id: Mapped[int] = mapped_column(Integer, nullable=False)
    affiliate_name: Mapped[str] = mapped_column(String, nullable=False)
    # When empty, the active year is the latest year stored for this affiliate.
    active_year: Mapped[int | None] = mapped_column(Integer, nullable=True)

    manifest_name: Mapped[str] = mapped_column(String, nullable=False)
    manifest_short_name: Mapped[str] = mapped_column(String, nullable=False)
    manifest_id: Mapped[str] = mapped_column(String, nullable=False)
    manifest_description: Mapped[str] = mapped_column(String, nullable=False)
    theme_color: Mapped[str] = mapped_column(
        String, nullable=False, default=THEME_COLOR
    )
    background_color: Mapped[str] = mapped_column(
        String, nullable=False, default=BACKGROUND_COLOR
    )


async def seed_affiliate_tenants(db_session: AsyncSession) -> None:
    """Insert any of the six gyms that are not in the tenant table yet."""
    existing = set(
        (await db_session.execute(select(AffiliateTenant.subdomain))).scalars().all()
    )
    added = False
    for tenant in TENANT_DEFAULTS:
        if tenant["subdomain"] in existing:
            continue
        db_session.add(
            AffiliateTenant(
                subdomain=tenant["subdomain"],
                affiliate_id=tenant["affiliate_id"],
                affiliate_name=tenant["affiliate_name"],
                manifest_name=tenant["manifest_name"],
                manifest_short_name=tenant["manifest_name"],
                manifest_id=tenant["manifest_id"],
                manifest_description=tenant["manifest_description"],
                theme_color=THEME_COLOR,
                background_color=BACKGROUND_COLOR,
            ),
        )
        added = True
    if added:
        await db_session.commit()


def subdomain_from_host(host: str | None) -> str | None:
    """Return the subdomain for a Host header, or the default gym for local development."""
    if not host:
        return None
    hostname = host.strip().lower()
    if hostname.startswith("["):
        hostname = hostname[1:].split("]", 1)[0]
    else:
        hostname = hostname.split(":", 1)[0]
    hostname = hostname.rstrip(".")

    if hostname in LOCAL_HOSTS or hostname.endswith(".local"):
        return DEFAULT_SUBDOMAIN

    labels = hostname.split(".")
    # Production hosts are <subdomain>.cfgames.site. <subdomain>.localhost is accepted for local checks.
    if len(labels) == 2 and labels[1] == "localhost":
        return labels[0]
    if len(labels) < 3:
        return None
    return labels[0]


async def get_tenant_by_subdomain(
    db_session: AsyncSession, subdomain: str
) -> AffiliateTenant | None:
    return await AffiliateTenant.find(async_session=db_session, subdomain=subdomain)


async def list_tenants(db_session: AsyncSession) -> list[AffiliateTenant]:
    result = await db_session.execute(
        select(AffiliateTenant).order_by(AffiliateTenant.subdomain)
    )
    return list(result.scalars().all())


async def resolve_active_year(db_session: AsyncSession, tenant: AffiliateTenant) -> int:
    if tenant.active_year:
        return tenant.active_year

    config_year = await db_session.scalar(
        select(func.max(AffiliateConfig.year)).where(
            AffiliateConfig.affiliate_id == tenant.affiliate_id
        ),
    )
    if config_year:
        return int(config_year)

    athlete_year = await db_session.scalar(
        select(func.max(Athlete.year)).where(
            Athlete.affiliate_id == tenant.affiliate_id
        ),
    )
    if athlete_year:
        return int(athlete_year)

    latest_year = await db_session.scalar(select(func.max(AffiliateConfig.year)))
    if latest_year:
        return int(latest_year)
    return DEFAULT_YEAR


def build_manifest(tenant: AffiliateTenant) -> dict:
    return {
        "name": tenant.manifest_name,
        "short_name": tenant.manifest_short_name,
        "id": tenant.manifest_id,
        "description": tenant.manifest_description,
        "display": "standalone",
        "orientation": "portrait",
        "scope": "./",
        "start_url": "./",
        "icons": [
            {
                "src": "icons/logo_192.jpg",
                "sizes": "192x192",
                "type": "image/jpeg",
                "purpose": "maskable any",
            },
            {
                "src": "icons/logo_512.jpg",
                "sizes": "512x512",
                "type": "image/jpeg",
                "purpose": "maskable any",
            },
        ],
        "theme_color": tenant.theme_color,
        "background_color": tenant.background_color,
        "display_override": [
            "standalone",
            "minimal-ui",
            "fullscreen",
            "browser",
            "window-controls-overlay",
        ],
        "launch_handler": {
            "client_mode": ["navigate-existing", "auto"],
        },
    }
