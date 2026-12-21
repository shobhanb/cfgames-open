# Age category rules: ordered list of {name, division_ids}.
# Order drives UI filters and auto-assign. First matching division_id wins.
# Unmapped divisions fall back to "Open".
# Operators may edit AffiliateConfig.age_category_rules in the DB, then call
# POST /affiliate_config/{affiliate_id}/{year}/reapply_age_categories.

AGE_CATEGORY_RULES_2026_PLUS = [
    {"name": "U18", "division_ids": [14, 15, 16, 17]},
    {"name": "Open", "division_ids": [1, 2]},
    {"name": "Masters 35-45", "division_ids": [12, 13, 18, 19]},
    {"name": "Masters 45-55", "division_ids": [3, 4, 5, 6]},
    {"name": "Masters 55+", "division_ids": [7, 8, 36, 37, 40, 41, 42, 43]},
]

AGE_CATEGORY_RULES_PRE_2026 = [
    {"name": "U18", "division_ids": [14, 15, 16, 17]},
    {"name": "Open", "division_ids": [1, 2]},
    {"name": "Masters", "division_ids": [3, 4, 5, 6, 12, 13, 18, 19]},
    {"name": "Masters 55+", "division_ids": [7, 8, 36, 37, 40, 41, 42, 43]},
]


def default_age_category_rules(year: int) -> list[dict]:
    return AGE_CATEGORY_RULES_2026_PLUS if year >= 2026 else AGE_CATEGORY_RULES_PRE_2026


AFFILIATE_CONFIG_DEFAULTS = [
    {
        "affiliate_id": 31316,
        "year": 2026,
        "participation_score": 1,
        "top3_score": 3,
        "judge_score": 2,
        "attendance_score": 2,
        "appreciation_score": 15,
        "rookie_score": 15,
        "side_challenge_score": 30,
        "spirit_score": 20,
        "social_media_score": 5,
        "use_scheduling": True,
        "use_appreciation": True,
        "age_category_rules": AGE_CATEGORY_RULES_2026_PLUS,
    },
    {
        "affiliate_id": 31316,
        "year": 2025,
        "participation_score": 1,
        "top3_score": 3,
        "judge_score": 2,
        "attendance_score": 2,
        "appreciation_score": 10,
        "rookie_score": 0,
        "side_challenge_score": 25,
        "spirit_score": 25,
        "social_media_score": 0,
        "use_scheduling": True,
        "use_appreciation": True,
        "age_category_rules": AGE_CATEGORY_RULES_PRE_2026,
    },
{
        "affiliate_id": 31316,
        "year": 2025,
        "participation_score": 1,
        "top3_score": 3,
        "judge_score": 2,
        "attendance_score": 2,
        "appreciation_score": 10,
        "rookie_score": 0,
        "side_challenge_score": 25,
        "spirit_score": 25,
        "social_media_score": 0,
        "use_scheduling": True,
        "use_appreciation": True,
        "age_category_rules": AGE_CATEGORY_RULES_PRE_2026,
    }
]

# Legacy constants for backward compatibility
PARTICIPATION_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["participation_score"]
TOP3_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["top3_score"]
JUDGE_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["judge_score"]
ATTENDANCE_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["attendance_score"]
DEFAULT_APPRECIATION_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["appreciation_score"]
DEFAULT_ROOKIE_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["rookie_score"]
DEFAULT_SIDE_CHALLENGE_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["side_challenge_score"]
DEFAULT_SPIRIT_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["spirit_score"]
DEFAULT_SOCIAL_MEDIA_SCORE = AFFILIATE_CONFIG_DEFAULTS[0]["social_media_score"]
