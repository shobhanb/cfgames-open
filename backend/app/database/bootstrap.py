"""One-shot schema patches for SQLite when create_all cannot add columns."""

from __future__ import annotations

import json
import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.affiliate_config.constants import default_age_category_rules

log = logging.getLogger("uvicorn.error")


async def ensure_affiliate_config_age_category_rules(conn: AsyncConnection) -> None:
    """Add age_category_rules column if missing and backfill nulls with year defaults."""
    result = await conn.execute(text("PRAGMA table_info(affiliate_config)"))
    columns = {row[1] for row in result.fetchall()}
    if not columns:
        return

    if "age_category_rules" not in columns:
        log.info("Adding affiliate_config.age_category_rules column")
        await conn.execute(text("ALTER TABLE affiliate_config ADD COLUMN age_category_rules JSON"))

    rows = await conn.execute(text("SELECT id, year, age_category_rules FROM affiliate_config"))
    for row in rows.fetchall():
        config_id, year, rules = row[0], row[1], row[2]
        if rules is None or rules == "" or rules == "null":
            payload = json.dumps(default_age_category_rules(int(year)))
            await conn.execute(
                text("UPDATE affiliate_config SET age_category_rules = :rules WHERE id = :id"),
                {"rules": payload, "id": str(config_id)},
            )
