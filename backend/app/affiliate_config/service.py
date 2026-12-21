from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.athlete.models import Athlete

from .age_categories import age_category_names, resolve_age_category
from .constants import (
    ATTENDANCE_SCORE,
    DEFAULT_APPRECIATION_SCORE,
    DEFAULT_ROOKIE_SCORE,
    DEFAULT_SIDE_CHALLENGE_SCORE,
    DEFAULT_SOCIAL_MEDIA_SCORE,
    DEFAULT_SPIRIT_SCORE,
    JUDGE_SCORE,
    PARTICIPATION_SCORE,
    TOP3_SCORE,
    default_age_category_rules,
)
from .models import AffiliateConfig
from .schemas import (
    AffiliateConfigCreate,
    AffiliateConfigUpdate,
    ReapplyAgeCategoriesResult,
)


async def get_db_affiliate_config(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
) -> AffiliateConfig | None:
    return await AffiliateConfig.find(
        async_session=db_session,
        affiliate_id=affiliate_id,
        year=year,
    )


async def get_db_affiliate_configs(
    db_session: AsyncSession,
    affiliate_id: int,
) -> list[AffiliateConfig]:
    return list(
        await AffiliateConfig.find_all(
            async_session=db_session,
            affiliate_id=affiliate_id,
        ),
    )


async def create_db_affiliate_config(
    db_session: AsyncSession,
    config_data: AffiliateConfigCreate,
) -> AffiliateConfig:
    rules = [rule.model_dump() for rule in config_data.age_category_rules] or default_age_category_rules(
        config_data.year,
    )
    new_config = AffiliateConfig(
        affiliate_id=config_data.affiliate_id,
        year=config_data.year,
        participation_score=config_data.participation_score,
        top3_score=config_data.top3_score,
        judge_score=config_data.judge_score,
        attendance_score=config_data.attendance_score,
        appreciation_score=config_data.appreciation_score,
        rookie_score=config_data.rookie_score,
        side_challenge_score=config_data.side_challenge_score,
        spirit_score=config_data.spirit_score,
        social_media_score=config_data.social_media_score,
        use_scheduling=config_data.use_scheduling,
        use_appreciation=config_data.use_appreciation,
        age_category_rules=rules,
    )
    db_session.add(new_config)
    await db_session.commit()
    await db_session.refresh(new_config)
    return new_config


async def update_db_affiliate_config(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
    config_data: AffiliateConfigUpdate,
) -> AffiliateConfig:
    config = await AffiliateConfig.find_or_raise(
        async_session=db_session,
        affiliate_id=affiliate_id,
        year=year,
    )

    update_data = config_data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(config, key, value)

    db_session.add(config)
    await db_session.commit()
    await db_session.refresh(config)
    return config


async def delete_db_affiliate_config(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
) -> None:
    config = await AffiliateConfig.find_or_raise(
        async_session=db_session,
        affiliate_id=affiliate_id,
        year=year,
    )
    await config.delete(async_session=db_session)


async def get_config_or_defaults(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
) -> AffiliateConfig:
    """Get affiliate config or return a config object with default values from constants."""
    config = await get_db_affiliate_config(db_session=db_session, affiliate_id=affiliate_id, year=year)

    if config:
        if not config.age_category_rules:
            config.age_category_rules = default_age_category_rules(year)
        return config

    # Return a config object with default values (not saved to DB)
    return AffiliateConfig(
        affiliate_id=affiliate_id,
        year=year,
        participation_score=PARTICIPATION_SCORE,
        top3_score=TOP3_SCORE,
        judge_score=JUDGE_SCORE,
        attendance_score=ATTENDANCE_SCORE,
        appreciation_score=DEFAULT_APPRECIATION_SCORE,
        rookie_score=DEFAULT_ROOKIE_SCORE,
        side_challenge_score=DEFAULT_SIDE_CHALLENGE_SCORE,
        spirit_score=DEFAULT_SPIRIT_SCORE,
        social_media_score=DEFAULT_SOCIAL_MEDIA_SCORE,
        age_category_rules=default_age_category_rules(year),
    )


async def reapply_age_categories(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
) -> ReapplyAgeCategoriesResult:
    """Rewrite Athlete.age_category for affiliate+year from current AffiliateConfig rules."""
    config = await get_config_or_defaults(db_session=db_session, affiliate_id=affiliate_id, year=year)
    rules = config.age_category_rules

    stmt = select(Athlete).where(
        (Athlete.affiliate_id == affiliate_id) & (Athlete.year == year),
    )
    result = await db_session.execute(stmt)
    athletes = result.scalars().all()

    updated_count = 0
    for athlete in athletes:
        new_category = resolve_age_category(athlete.division_id, rules, year=year)
        if athlete.age_category != new_category:
            athlete.age_category = new_category
            updated_count += 1

    if updated_count:
        await db_session.commit()

    return ReapplyAgeCategoriesResult(
        affiliate_id=affiliate_id,
        year=year,
        updated_count=updated_count,
    )


async def get_age_category_names_for_affiliate(
    db_session: AsyncSession,
    affiliate_id: int,
    year: int,
) -> list[str]:
    config = await get_config_or_defaults(db_session=db_session, affiliate_id=affiliate_id, year=year)
    return age_category_names(config.age_category_rules, year)
