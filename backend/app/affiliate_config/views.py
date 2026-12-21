from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import JSONResponse

from app.apikey_auth.dependencies import api_key_admin_dependency
from app.database.dependencies import db_dependency
from app.firebase_auth.dependencies import admin_user_dependency

from .constants import AFFILIATE_CONFIG_DEFAULTS
from .models import AffiliateConfig
from .schemas import (
    AffiliateConfigCreate,
    AffiliateConfigModel,
    ReapplyAgeCategoriesResult,
    TenantBranding,
    TenantConfig,
)
from .service import (
    create_db_affiliate_config,
    get_db_affiliate_config,
    reapply_age_categories,
)
from .tenants import (
    AffiliateTenant,
    build_manifest,
    get_tenant_by_subdomain,
    list_tenants,
    resolve_active_year,
    subdomain_from_host,
)

affiliate_config_router = APIRouter(
    prefix="/affiliate_config",
    tags=["affiliate_config"],
)

manifest_router = APIRouter(tags=["manifest"])


async def tenant_for_request(
    db_session: db_dependency, request: Request
) -> AffiliateTenant:
    subdomain = subdomain_from_host(request.headers.get("host"))
    tenant = await get_tenant_by_subdomain(db_session, subdomain) if subdomain else None
    if tenant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No gym is configured for this host",
        )
    return tenant


async def tenant_config(
    db_session: db_dependency, tenant: AffiliateTenant
) -> TenantConfig:
    return TenantConfig(
        subdomain=tenant.subdomain,
        affiliate_id=tenant.affiliate_id,
        affiliate_name=tenant.affiliate_name,
        year=await resolve_active_year(db_session, tenant),
        branding=TenantBranding(
            manifest_name=tenant.manifest_name,
            manifest_short_name=tenant.manifest_short_name,
            manifest_id=tenant.manifest_id,
            manifest_description=tenant.manifest_description,
            theme_color=tenant.theme_color,
            background_color=tenant.background_color,
        ),
    )


@affiliate_config_router.get(
    "/by-host",
    status_code=status.HTTP_200_OK,
    response_model=TenantConfig,
)
async def get_affiliate_config_by_host(
    request: Request,
    db_session: db_dependency,
) -> TenantConfig:
    """Return the affiliate ID, name, active year and branding for the request host."""
    tenant = await tenant_for_request(db_session, request)
    return await tenant_config(db_session, tenant)


@affiliate_config_router.get(
    "/tenants",
    status_code=status.HTTP_200_OK,
    response_model=list[TenantConfig],
)
async def get_affiliate_tenants(db_session: db_dependency) -> list[TenantConfig]:
    """List every configured gym, including the active year used by scheduled refreshes."""
    return [
        await tenant_config(db_session, tenant)
        for tenant in await list_tenants(db_session)
    ]


@manifest_router.get("/manifest.webmanifest", include_in_schema=False)
async def get_manifest(request: Request, db_session: db_dependency) -> JSONResponse:
    """Build the PWA manifest for the gym served on the request host."""
    tenant = await tenant_for_request(db_session, request)
    return JSONResponse(
        content=build_manifest(tenant),
        media_type="application/manifest+json",
        headers={"Cache-Control": "no-cache"},
    )


@affiliate_config_router.get(
    "/{affiliate_id}/{year}/",
    status_code=status.HTTP_200_OK,
    response_model=AffiliateConfigModel | None,
)
async def get_affiliate_config(
    db_session: db_dependency,
    affiliate_id: int,
    year: int,
) -> AffiliateConfig | None:
    """Get affiliate config for a specific affiliate and year."""
    return await get_db_affiliate_config(
        db_session=db_session, affiliate_id=affiliate_id, year=year
    )


@affiliate_config_router.post(
    "/initialize",
    status_code=status.HTTP_201_CREATED,
    response_model=list[AffiliateConfigModel],
)
async def initialize_affiliate_config(
    db_session: db_dependency,
    _: api_key_admin_dependency,
) -> list[AffiliateConfig]:
    """Initialize affiliate configs with default values from constants."""
    configs = []
    for config_dict in AFFILIATE_CONFIG_DEFAULTS:
        config_data = AffiliateConfigCreate(**config_dict)
        config = await create_db_affiliate_config(
            db_session=db_session, config_data=config_data
        )
        configs.append(config)
    return configs


@affiliate_config_router.post(
    "/{affiliate_id}/{year}/reapply_age_categories",
    status_code=status.HTTP_200_OK,
    response_model=ReapplyAgeCategoriesResult,
)
async def reapply_affiliate_age_categories(
    db_session: db_dependency,
    affiliate_id: int,
    year: int,
    _: admin_user_dependency,
) -> ReapplyAgeCategoriesResult:
    """Recompute Athlete.age_category from AffiliateConfig.age_category_rules.

    Call this after editing age_category_rules directly in the database.
    """
    return await reapply_age_categories(
        db_session=db_session,
        affiliate_id=affiliate_id,
        year=year,
    )
