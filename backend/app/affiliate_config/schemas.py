from pydantic import Field

from app.schemas import CustomBaseModel


class AgeCategoryRule(CustomBaseModel):
    name: str
    division_ids: list[int]


class AffiliateConfigBase(CustomBaseModel):
    participation_score: int = 1
    top3_score: int = 3
    judge_score: int = 2
    attendance_score: int = 2
    appreciation_score: int = 10
    rookie_score: int = 5
    side_challenge_score: int = 25
    spirit_score: int = 10
    social_media_score: int = 0
    use_scheduling: bool = True
    use_appreciation: bool = True
    age_category_rules: list[AgeCategoryRule] = Field(default_factory=list)


class AffiliateConfigModel(AffiliateConfigBase):
    affiliate_id: int
    year: int


class AffiliateConfigCreate(AffiliateConfigBase):
    affiliate_id: int
    year: int


class AffiliateConfigUpdate(CustomBaseModel):
    participation_score: int | None = None
    top3_score: int | None = None
    judge_score: int | None = None
    attendance_score: int | None = None
    appreciation_score: int | None = None
    rookie_score: int | None = None
    side_challenge_score: int | None = None
    spirit_score: int | None = None
    social_media_score: int | None = None
    use_scheduling: bool | None = None
    use_appreciation: bool | None = None
    age_category_rules: list[AgeCategoryRule] | None = None


class ReapplyAgeCategoriesResult(CustomBaseModel):
    affiliate_id: int
    year: int
    updated_count: int


class TenantBranding(CustomBaseModel):
    manifest_name: str
    manifest_short_name: str
    manifest_id: str
    manifest_description: str
    theme_color: str
    background_color: str


class TenantConfig(CustomBaseModel):
    subdomain: str
    affiliate_id: int
    affiliate_name: str
    year: int
    branding: TenantBranding
