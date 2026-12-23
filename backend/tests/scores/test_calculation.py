"""How points are awarded. These decide the Community Cup, so every rule has a small worked example."""

from typing import Any

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.affiliate_config.constants import AFFILIATE_CONFIG_DEFAULTS
from app.affiliate_config.models import AffiliateConfig
from app.attendance.models import Attendance
from app.cf_games.service import (
    apply_attendance_scores,
    apply_individual_side_scores,
    apply_judge_score,
    apply_participation_score,
    apply_ranks,
    apply_side_scores,
    apply_top3_score,
    apply_total_individual_score,
    apply_total_team_score,
    update_affiliate_scores,
)
from app.events.models import Events
from app.individual_side_scores.models import IndividualSideScores
from app.score.models import Score
from app.sidescore.models import SideScore
from tests.support.cfmf import AFFILIATE_ID, OTHER_AFFILIATE_ID, YEAR, make_athlete

pytestmark = pytest.mark.anyio

EVENT: dict[str, Any] = {"affiliate_id": AFFILIATE_ID, "year": YEAR}
LAST_YEAR = YEAR - 1


def result(crossfit_id: int, ordinal: int = 1, score: int = 100, year: int = YEAR, **overrides: Any) -> Score:
    """Return one athlete's workout result, before any points."""
    fields: dict[str, Any] = {
        "crossfit_id": crossfit_id,
        "ordinal": ordinal,
        "year": year,
        "rank": 1,
        "score": score,
        "valid": True,
        "score_display": str(score),
        "scaled": 0,
        "affiliate_scaled": "RX",
    }
    return Score(**fields | overrides)


async def save(session: AsyncSession, *rows: object) -> None:
    session.add_all(rows)
    await session.flush()


async def points(session: AsyncSession, field: str, year: int = YEAR) -> dict[tuple[int, int], int]:
    """Return one kind of points as (athlete, workout) -> points, leaving out zeros."""
    session.expunge_all()
    rows = (await session.execute(select(Score).where(Score.year == year))).scalars().all()
    return {(row.crossfit_id, row.ordinal): getattr(row, field) for row in rows if getattr(row, field)}


# Points from the workout itself


async def test_participation_is_a_point_for_each_workout_with_a_score(db_session: AsyncSession) -> None:
    await save(db_session, make_athlete(1), make_athlete(2), result(1, 1), result(1, 2), result(2, 1, score=0))

    await apply_participation_score(db_session, **EVENT)

    assert await points(db_session, "participation_score") == {(1, 1): 1, (1, 2): 1}


async def test_second_parts_of_a_workout_and_non_scoring_teams_earn_nothing(db_session: AsyncSession) -> None:
    await save(
        db_session,
        Events(year=YEAR, ordinal=2, event="26.1b"),
        make_athlete(1),
        make_athlete(2, team_name="Coaches"),
        result(1, 1),
        result(1, 2),
        result(2, 1),
    )

    await apply_participation_score(db_session, **EVENT)

    assert await points(db_session, "participation_score") == {(1, 1): 1}


async def test_ranks_are_separate_for_each_workout_gender_category_and_scaling(db_session: AsyncSession) -> None:
    women = [make_athlete(n, gender="F") for n in (1, 2, 3)]
    await save(
        db_session,
        *women,
        make_athlete(4, gender="M"),
        make_athlete(5, gender="F", age_category="Masters 35-45"),
        result(1, score=50),
        result(2, score=90),
        result(3, score=99, scaled=1, affiliate_scaled="Scaled"),
        result(4, score=10),
        result(5, score=10),
        result(1, 2, score=70),
    )

    await apply_ranks(db_session, **EVENT)

    assert await points(db_session, "affiliate_rank") == {(1, 1): 2, (2, 1): 1, (3, 1): 1, (4, 1): 1, (5, 1): 1, (1, 2): 1}


async def test_top_three_share_points_on_a_tie_and_skip_non_scoring_teams(db_session: AsyncSession) -> None:
    athletes = [make_athlete(n, gender="F") for n in (1, 2, 3, 4, 5)]
    await save(
        db_session,
        *athletes,
        make_athlete(9, gender="F", team_name="Coaches"),
        result(9, score=100),
        result(1, score=90),
        result(2, score=80),
        result(3, score=70),
        result(4, score=70),
        result(5, score=60),
    )

    await apply_top3_score(db_session, **EVENT)

    # The coach's better score does not take a place.
    assert await points(db_session, "top3_score") == {(1, 1): 3, (2, 1): 3, (3, 1): 3, (4, 1): 3}


async def test_judging_earns_points_once_per_workout(db_session: AsyncSession) -> None:
    await save(
        db_session,
        make_athlete(1, name="Asha Rao"),
        make_athlete(2),
        make_athlete(3),
        result(1, 1),
        result(1, 2),
        result(2, 1, judge_name="Asha Rao"),
        result(3, 1, judge_name="Asha Rao"),
        result(3, 2, judge_name="Somebody Else"),
    )

    await apply_judge_score(db_session, **EVENT)

    assert await points(db_session, "judge_score") == {(1, 1): 2}


# Points given by the gym


async def test_attendance_earns_points_for_the_workouts_attended(db_session: AsyncSession) -> None:
    await save(
        db_session,
        make_athlete(1),
        make_athlete(2),
        result(1, 1),
        result(1, 2),
        result(2, 1),
        Attendance(crossfit_id=1, year=YEAR, ordinal=1),
    )

    await apply_attendance_scores(db_session, **EVENT)

    assert await points(db_session, "attendance_score") == {(1, 1): 2}


async def test_attendance_last_year_earns_nothing_this_year(db_session: AsyncSession) -> None:
    await save(
        db_session,
        make_athlete(1),
        make_athlete(1, year=LAST_YEAR),
        result(1),
        result(1, year=LAST_YEAR),
        Attendance(crossfit_id=1, year=LAST_YEAR, ordinal=1),
    )

    await apply_attendance_scores(db_session, **EVENT)

    assert await points(db_session, "attendance_score") == {}


async def test_appreciation_and_rookie_points_belong_to_one_year(db_session: AsyncSession) -> None:
    def award(year: int, ordinal: int, score_type: str, score: int) -> IndividualSideScores:
        return IndividualSideScores(
            year=year, affiliate_id=AFFILIATE_ID, crossfit_id=1, ordinal=ordinal, score_type=score_type, score=score
        )

    await save(
        db_session,
        make_athlete(1),
        make_athlete(1, year=LAST_YEAR),
        *(result(1, ordinal, year=year) for year in (YEAR, LAST_YEAR) for ordinal in (1, 2, 3)),
        award(YEAR, 1, "appreciation", 15),
        award(YEAR, 2, "rookie", 15),
        award(LAST_YEAR, 3, "appreciation", 10),
    )

    await apply_individual_side_scores(db_session, **EVENT)

    assert await points(db_session, "appreciation_score") == {(1, 1): 15}
    assert await points(db_session, "rookie_score") == {(1, 2): 15}
    assert await points(db_session, "appreciation_score", LAST_YEAR) == {}


async def test_side_scores_are_held_by_the_team_leader(db_session: AsyncSession) -> None:
    def award(score_type: str, score: int, ordinal: int = 1) -> SideScore:
        return SideScore(
            year=YEAR, affiliate_id=AFFILIATE_ID, ordinal=ordinal, score_type=score_type, team_name="Red", score=score
        )

    await save(
        db_session,
        make_athlete(1, team_name="Red", team_role=0),
        make_athlete(2, team_name="Red", team_role=2),
        make_athlete(3, team_name="Blue", team_role=2),
        *(result(crossfit_id) for crossfit_id in (1, 2, 3)),
        result(1, 2),  # The leader did not do the second workout.
        award("side_challenge", 30),
        award("spirit", 20),
        award("social_media", 5, ordinal=2),
    )

    await apply_side_scores(db_session, **EVENT)

    assert await points(db_session, "side_challenge_score") == {(2, 1): 30}
    assert await points(db_session, "spirit_score") == {(2, 1): 20}
    assert await points(db_session, "social_media_score") == {(1, 2): 5}


@pytest.mark.parametrize("rival", [{"year": LAST_YEAR}, {"affiliate_id": OTHER_AFFILIATE_ID}])
async def test_side_scores_do_not_go_to_a_team_with_the_same_name_elsewhere(
    db_session: AsyncSession, rival: dict[str, int]
) -> None:
    """The other team has the higher-ranked leader, last year or at another gym."""
    await save(
        db_session,
        make_athlete(9, team_name="Red", team_role=2, **rival),
        make_athlete(1, team_name="Red", team_role=1),
        result(9, year=rival.get("year", YEAR)),
        result(1),
        SideScore(
            year=YEAR, affiliate_id=AFFILIATE_ID, ordinal=1, score_type="side_challenge", team_name="Red", score=30
        ),
    )

    await apply_side_scores(db_session, **EVENT)

    assert await points(db_session, "side_challenge_score") == {(1, 1): 30}
    assert await points(db_session, "side_challenge_score", LAST_YEAR) == {}


# Totals


async def test_totals_add_up_every_kind_of_point(db_session: AsyncSession) -> None:
    individual = {
        "participation_score": 1,
        "top3_score": 3,
        "judge_score": 2,
        "attendance_score": 2,
        "appreciation_score": 15,
        "rookie_score": 15,
    }
    team_only = {"side_challenge_score": 30, "spirit_score": 20, "social_media_score": 5}
    await save(db_session, make_athlete(1), result(1, **individual, **team_only))

    await apply_total_individual_score(db_session, **EVENT)
    await apply_total_team_score(db_session, **EVENT)

    assert await points(db_session, "total_individual_score") == {(1, 1): 38}
    assert await points(db_session, "total_team_score") == {(1, 1): 93}


async def test_weights_come_from_the_gyms_settings_for_the_year(db_session: AsyncSession) -> None:
    settings = AFFILIATE_CONFIG_DEFAULTS[0] | {"participation_score": 4, "attendance_score": 7}
    await save(
        db_session,
        AffiliateConfig(**settings),
        make_athlete(1),
        result(1),
        Attendance(crossfit_id=1, year=YEAR, ordinal=1),
    )

    await apply_participation_score(db_session, **EVENT)
    await apply_attendance_scores(db_session, **EVENT)

    assert await points(db_session, "participation_score") == {(1, 1): 4}
    assert await points(db_session, "attendance_score") == {(1, 1): 7}


async def season(session: AsyncSession) -> None:
    """Two gyms over two years, with the same people, team names and workouts."""
    for year in (YEAR, LAST_YEAR):
        for affiliate_id, ids in ((AFFILIATE_ID, (1, 2, 3)), (OTHER_AFFILIATE_ID, (11, 12, 13))):
            for number, crossfit_id in enumerate(ids):
                await save(
                    session,
                    make_athlete(crossfit_id, affiliate_id, year, team_name="Red", team_role=2 - number, gender="F"),
                    *(result(crossfit_id, ordinal, score=50 + crossfit_id, year=year) for ordinal in (1, 2)),
                    Attendance(crossfit_id=crossfit_id, year=year, ordinal=1 if year == YEAR else 2),
                    IndividualSideScores(
                        year=year,
                        affiliate_id=affiliate_id,
                        crossfit_id=crossfit_id,
                        ordinal=1 if year == YEAR else 2,
                        score_type="appreciation",
                        score=number + 1,
                    ),
                )
            await save(
                session,
                SideScore(
                    year=year, affiliate_id=affiliate_id, ordinal=1, score_type="spirit", team_name="Red", score=20
                ),
            )


async def recalculate(session: AsyncSession, affiliate_id: int, year: int) -> None:
    """Do what the nightly refresh and the "Apply attendance" button do."""
    await update_affiliate_scores(session, affiliate_id=affiliate_id, year=year)
    await apply_attendance_scores(session, affiliate_id=affiliate_id, year=year)
    await apply_total_individual_score(session, affiliate_id=affiliate_id, year=year)
    await apply_total_team_score(session, affiliate_id=affiliate_id, year=year)


async def every_score(session: AsyncSession) -> dict[tuple[int, int, int], dict[str, int]]:
    """Return all points of all results as (athlete, year, workout) -> kind -> points."""
    session.expunge_all()
    rows = (await session.execute(select(Score))).scalars().all()
    kinds = [column.key for column in Score.__table__.columns if column.key.endswith("_score")]
    return {(row.crossfit_id, row.year, row.ordinal): {kind: getattr(row, kind) for kind in kinds} for row in rows}


@pytest.mark.parametrize("affiliate_id", [AFFILIATE_ID, OTHER_AFFILIATE_ID])
@pytest.mark.parametrize("year", [YEAR, LAST_YEAR])
async def test_recalculating_one_season_changes_no_other_season_or_gym(
    db_session: AsyncSession, affiliate_id: int, year: int
) -> None:
    await season(db_session)
    before = await every_score(db_session)

    await recalculate(db_session, affiliate_id, year)

    ours = range(1, 10) if affiliate_id == AFFILIATE_ID else range(11, 20)
    changed = {key for key, scores in (await every_score(db_session)).items() if scores != before[key]}
    assert changed == {key for key in before if key[0] in ours and key[1] == year}


async def test_recalculating_twice_gives_the_same_points(db_session: AsyncSession) -> None:
    await season(db_session)
    await recalculate(db_session, AFFILIATE_ID, YEAR)
    once = await every_score(db_session)

    await recalculate(db_session, AFFILIATE_ID, YEAR)

    assert await every_score(db_session) == once


async def test_a_full_season_by_hand(db_session: AsyncSession) -> None:
    await season(db_session)

    await recalculate(db_session, AFFILIATE_ID, YEAR)

    totals = {
        key: (scores["total_individual_score"], scores["total_team_score"])
        for key, scores in (await every_score(db_session)).items()
    }
    # Each workout: 1 for taking part and 3 for the top three. The first one adds 2 for
    # attendance and 1, 2 or 3 for appreciation. The leader also holds the team's 20 for spirit.
    assert {key[::2]: value for key, value in totals.items() if key[0] < 10 and key[1] == YEAR} == {
        (1, 1): (7, 27),
        (2, 1): (8, 8),
        (3, 1): (9, 9),
        (1, 2): (4, 4),
        (2, 2): (4, 4),
        (3, 2): (4, 4),
    }
