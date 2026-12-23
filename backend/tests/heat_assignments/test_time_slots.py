import pytest

from app.heat_assignments.rules.time_slots import (
    PREFERRED_ATHLETE_BUFFER_MINUTES,
    get_time_slot_for_heat,
    is_within_time_buffer,
)
from tests.support.cfmf import heat_time


@pytest.mark.parametrize(
    ("day", "time", "expected"),
    [
        ("Fri", "17:30", "Fri 5PM"),
        ("Sat", "06:00", "Sat 6AM"),
        ("Sat", "06:59", "Sat 6AM"),
        ("Sat", "07:00", "Sat 7AM"),
        ("Sun", "11:59", "Sun 11AM"),
        ("Sun", "12:00", "Sun 12PM"),
        ("Mon", "00:15", "Mon 12AM"),
        ("Mon", "23:45", "Mon 11PM"),
    ],
)
def test_heat_belongs_to_the_hour_it_starts_in(day: str, time: str, expected: str) -> None:
    assert get_time_slot_for_heat(heat_time(day, time)) == expected


def test_days_outside_the_competition_have_no_slot() -> None:
    assert get_time_slot_for_heat(heat_time("Thu", "18:00")) == ""


def test_preferred_athlete_buffer_is_fifteen_minutes() -> None:
    assert PREFERRED_ATHLETE_BUFFER_MINUTES == 15


@pytest.mark.parametrize(
    ("time", "matches"),
    [("17:44", False), ("17:45", True), ("18:00", True), ("18:15", True), ("18:16", False)],
)
def test_heat_matches_up_to_the_buffer_either_side(time: str, matches: bool) -> None:
    assert is_within_time_buffer(heat_time("Fri", time), "Fri 6PM") is matches


@pytest.mark.parametrize(
    ("requested", "day", "time"),
    [
        ("Sat 6AM", "Sat", "06:00"),
        ("Sat 6:30AM", "Sat", "06:30"),
        ("Fri 6:45PM", "Fri", "18:45"),
        ("Sun 12PM", "Sun", "12:00"),
        ("Sun 12:30PM", "Sun", "12:30"),
        ("Mon 12AM", "Mon", "00:00"),
    ],
)
def test_requested_time_formats(requested: str, day: str, time: str) -> None:
    assert is_within_time_buffer(heat_time(day, time), requested, buffer_minutes=0)


def test_same_time_on_another_day_does_not_match() -> None:
    assert not is_within_time_buffer(heat_time("Sat", "18:00"), "Fri 6PM")


@pytest.mark.parametrize("requested", ["", "Sat", "Sat 6", "Sat 0600", "Thu 6PM", "sat 6AM", "Sat 6 AM"])
def test_unusable_requests_match_nothing(requested: str) -> None:
    assert not any(
        is_within_time_buffer(heat_time(day, time), requested, buffer_minutes=24 * 60)
        for day in ("Thu", "Fri", "Sat", "Sun", "Mon")
        for time in ("00:00", "06:00", "18:00")
    )
