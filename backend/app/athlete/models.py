from __future__ import annotations

from sqlalchemy import Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.cf_games.constants import DEFAULT_TEAM_NAME
from app.database.base import Base


class Athlete(Base):
    __table_args__ = (UniqueConstraint("crossfit_id", "year"),)

    crossfit_id: Mapped[int] = mapped_column(Integer)
    year: Mapped[int] = mapped_column(Integer)

    # CF Games data
    affiliate_id: Mapped[int] = mapped_column(Integer)
    affiliate_name: Mapped[str] = mapped_column(String)
    name: Mapped[str] = mapped_column(String)
    first_name: Mapped[str] = mapped_column(String)
    last_name: Mapped[str] = mapped_column(String)
    gender: Mapped[str] = mapped_column(String)
    division_id: Mapped[int] = mapped_column(Integer)
    age: Mapped[int] = mapped_column(Integer)

    # Affiliate columns — age_category is set in CF refresh / reapply from AffiliateConfig rules
    age_category: Mapped[str] = mapped_column(String, default="Open")
    team_name: Mapped[str] = mapped_column(String, default=DEFAULT_TEAM_NAME)
    team_role: Mapped[int] = mapped_column(Integer, default=0)
