"""Resolve CF division_id → affiliate age category from config rules."""

from __future__ import annotations

from typing import Any

from .constants import default_age_category_rules

DEFAULT_AGE_CATEGORY = "Open"


def normalize_age_category_rules(rules: list[dict[str, Any]] | None, year: int) -> list[dict[str, Any]]:
    if rules:
        return rules
    return default_age_category_rules(year)


def age_category_names(rules: list[dict[str, Any]] | None, year: int) -> list[str]:
    return [rule["name"] for rule in normalize_age_category_rules(rules, year)]


def resolve_age_category(
    division_id: int,
    rules: list[dict[str, Any]] | None,
    *,
    year: int | None = None,
) -> str:
    """Return the first rule whose division_ids contain division_id, else Open."""
    effective_rules = rules
    if not effective_rules and year is not None:
        effective_rules = default_age_category_rules(year)
    if not effective_rules:
        return DEFAULT_AGE_CATEGORY

    for rule in effective_rules:
        division_ids = rule.get("division_ids") or []
        if division_id in division_ids:
            return str(rule["name"])
    return DEFAULT_AGE_CATEGORY
