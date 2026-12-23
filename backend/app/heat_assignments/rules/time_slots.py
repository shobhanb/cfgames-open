"""Time slots such as "Sat 6PM", used for judge availability and preferred athletes."""

import datetime as dt

# How far from a preferred athlete's requested time their heat may start.
PREFERRED_ATHLETE_BUFFER_MINUTES = 15

# Heats run from Friday to Monday. Other days have no time slots.
_DAY_NAMES = {4: "Fri", 5: "Sat", 6: "Sun", 0: "Mon"}
_DAY_NUMBERS = {name: number for number, name in _DAY_NAMES.items()}


def get_time_slot_for_heat(heat_time: dt.datetime) -> str:
    """Return the one-hour slot a heat starts in, or "" on a day without slots.

    "Sat 6PM" covers 6:00 PM to 6:59 PM.
    """
    day_name = _DAY_NAMES.get(heat_time.weekday())
    if not day_name:
        return ""
    period = "AM" if heat_time.hour < 12 else "PM"
    return f"{day_name} {heat_time.hour % 12 or 12}{period}"


def is_within_time_buffer(
    heat_time: dt.datetime,
    preferred_time_slot: str,
    buffer_minutes: int = PREFERRED_ATHLETE_BUFFER_MINUTES,
) -> bool:
    """Return whether a heat starts on the requested day, close enough to the requested time.

    A request that is not a day and a time, such as "" or "Tue 7AM", matches no heat.
    """
    requested = _parse_time_slot(preferred_time_slot)
    if requested is None:
        return False
    requested_weekday, requested_minutes = requested
    if heat_time.weekday() != requested_weekday:
        return False
    heat_minutes = heat_time.hour * 60 + heat_time.minute
    return abs(heat_minutes - requested_minutes) <= buffer_minutes


def _parse_time_slot(time_slot: str) -> tuple[int, int] | None:
    """Return the weekday and minutes after midnight for a slot like "Sat 6AM" or "Fri 6:45PM"."""
    parts = time_slot.split()
    if len(parts) != 2:
        return None
    day, time = parts
    weekday = _DAY_NUMBERS.get(day)
    period = time[-2:]
    if weekday is None or period not in {"AM", "PM"}:
        return None

    hour_text, colon, minute_text = time[:-2].partition(":")
    hour = int(hour_text)
    minute = int(minute_text) if colon else 0
    if period == "AM" and hour == 12:
        hour = 0
    elif period == "PM" and hour != 12:
        hour += 12
    return weekday, hour * 60 + minute
