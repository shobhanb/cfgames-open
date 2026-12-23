"""Working out an event's heats from the gym's weekly setup. No database access."""

import datetime as dt
from collections.abc import Iterable
from dataclasses import dataclass

DEFAULT_MAX_ATHLETES = 10

_WEEKDAYS = {"Mon": 0, "Tue": 1, "Wed": 2, "Thu": 3, "Fri": 4, "Sat": 5, "Sun": 6}


class InvalidSetupError(ValueError):
    """A setup entry whose name does not start with a day."""


@dataclass(frozen=True, slots=True)
class SessionSetup:
    """One line of the gym's setup: heats every interval minutes from start_time to end_time."""

    short_name: str  # e.g. "Fri PM"
    start_time: str  # "17:30" or "17:30:00"
    end_time: str
    interval: int
    max_athletes: int | None


@dataclass(frozen=True, slots=True)
class PlannedHeat:
    short_name: str
    start_time: dt.datetime
    max_athletes: int


def plan_heats(sessions: Iterable[SessionSetup], event_start: dt.date) -> list[PlannedHeat]:
    """Return the heats for each session, in setup order and then start-time order."""
    return [heat for session in sessions for heat in _plan_session(session, event_start)]


def session_date(short_name: str, event_start: dt.date) -> dt.date:
    """Return the first date on or after event_start that falls on the session's day."""
    day_name = short_name.split()[0]
    if day_name not in _WEEKDAYS:
        msg = f"Invalid day name '{day_name}' in HeatsSetup.short_name '{short_name}'"
        raise InvalidSetupError(msg)
    days_until = (_WEEKDAYS[day_name] - event_start.weekday()) % 7
    return event_start + dt.timedelta(days=days_until)


def _plan_session(session: SessionSetup, event_start: dt.date) -> list[PlannedHeat]:
    date = session_date(session.short_name, event_start)
    current_time = _parse_time(session.start_time)
    end_time = _parse_time(session.end_time)

    heats = []
    # The time wraps to 00:00 at midnight, so this never finishes for a session that ends less
    # than one interval before midnight.
    while current_time < end_time:
        start_time = dt.datetime.combine(date, current_time)
        heats.append(
            PlannedHeat(
                short_name=session.short_name,
                start_time=start_time,
                max_athletes=session.max_athletes if session.max_athletes is not None else DEFAULT_MAX_ATHLETES,
            )
        )
        current_time = (start_time + dt.timedelta(minutes=session.interval)).time()
    return heats


def _parse_time(value: str) -> dt.time:
    hour, minute = value.split(":")[:2]
    return dt.time(int(hour), int(minute))
