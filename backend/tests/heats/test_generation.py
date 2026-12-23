import datetime as dt

import pytest

from app.heats.generation import InvalidSetupError, PlannedHeat, SessionSetup, plan_heats, session_date

THURSDAY = dt.date(2026, 2, 26)  # 26.1


def session(short_name: str, start: str, end: str, interval: int = 30, max_athletes: int | None = 10) -> SessionSetup:
    return SessionSetup(short_name, start, end, interval, max_athletes)


def times(*sessions: SessionSetup) -> list[str]:
    return [heat.start_time.strftime("%a %d %b %H:%M") for heat in plan_heats(sessions, THURSDAY)]


@pytest.mark.parametrize(
    ("day", "expected"),
    [
        ("Thu", dt.date(2026, 2, 26)),
        ("Fri", dt.date(2026, 2, 27)),
        ("Sun", dt.date(2026, 3, 1)),
        ("Mon", dt.date(2026, 3, 2)),
        ("Wed", dt.date(2026, 3, 4)),
    ],
)
def test_sessions_fall_on_the_first_such_day_from_the_event_start(day: str, expected: dt.date) -> None:
    assert session_date(f"{day} AM", THURSDAY) == expected


def test_heats_start_at_each_interval_before_the_end_time() -> None:
    assert times(session("Fri PM", "17:30", "19:00")) == ["Fri 27 Feb 17:30", "Fri 27 Feb 18:00", "Fri 27 Feb 18:30"]


def test_last_heat_may_start_just_before_the_end_time() -> None:
    assert times(session("Fri PM", "17:30", "18:05", interval=20)) == ["Fri 27 Feb 17:30", "Fri 27 Feb 17:50"]


def test_sessions_keep_the_order_of_the_setup() -> None:
    assert times(session("Mon PM", "18:00", "18:30"), session("Fri PM", "17:30", "18:00")) == [
        "Mon 02 Mar 18:00",
        "Fri 27 Feb 17:30",
    ]


def test_times_may_include_seconds() -> None:
    assert times(session("Fri PM", "17:30:00", "18:00:00")) == ["Fri 27 Feb 17:30"]


@pytest.mark.parametrize(("setting", "expected"), [(6, 6), (None, 10), (0, 0)])
def test_heat_limit_defaults_to_ten(setting: int | None, expected: int) -> None:
    [heat] = plan_heats([session("Fri PM", "17:30", "18:00", max_athletes=setting)], THURSDAY)

    assert heat == PlannedHeat("Fri PM", dt.datetime(2026, 2, 27, 17, 30), expected)


@pytest.mark.parametrize("end", ["17:30", "17:00"])
def test_session_that_ends_before_it_starts_has_no_heats(end: str) -> None:
    assert times(session("Fri PM", "17:30", end)) == []


@pytest.mark.parametrize("short_name", ["Friday PM", "fri PM", "Evening"])
def test_session_must_start_with_a_day(short_name: str) -> None:
    with pytest.raises(InvalidSetupError, match="Invalid day name"):
        plan_heats([session(short_name, "17:30", "18:00")], THURSDAY)
