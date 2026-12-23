"""Which athletes can be placed in heats, and which are placed first."""

from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass

from .data import AthletePreferences, TimePreference

NOT_AVAILABLE = "NA"


@dataclass(frozen=True, slots=True)
class SkippedAthlete:
    crossfit_id: int
    name: str
    reason: str


@dataclass(frozen=True, slots=True)
class PriorityGroups:
    """Athletes in the order the groups are placed."""

    preferred: list[AthletePreferences]
    preferred_judges: list[AthletePreferences]
    everyone_else: list[AthletePreferences]


def organize_athlete_preferences(
    rows: Iterable[tuple[int, str, int, str]],
) -> dict[int, AthletePreferences]:
    """Group (crossfit_id, name, preference_nbr, preference) rows by athlete, keeping row order."""
    names: dict[int, str] = {}
    preferences: dict[int, list[TimePreference]] = {}
    for crossfit_id, name, preference_nbr, preference in rows:
        names.setdefault(crossfit_id, name)
        preferences.setdefault(crossfit_id, []).append(TimePreference(preference_nbr, preference))
    return {
        crossfit_id: AthletePreferences(crossfit_id, names[crossfit_id], tuple(athlete_preferences))
        for crossfit_id, athlete_preferences in preferences.items()
    }


def filter_available_athletes(
    athletes: Mapping[int, AthletePreferences],
) -> tuple[dict[int, AthletePreferences], list[SkippedAthlete]]:
    """Set aside athletes whose first preference is "NA"."""
    available: dict[int, AthletePreferences] = {}
    skipped: list[SkippedAthlete] = []
    for crossfit_id, athlete in athletes.items():
        if athlete.preferences and athlete.preferences[0].preference == NOT_AVAILABLE:
            skipped.append(SkippedAthlete(crossfit_id, athlete.name, "Not available (NA at preference 0)"))
        else:
            available[crossfit_id] = athlete
    return available, skipped


def group_by_priority(
    athletes: Iterable[AthletePreferences],
    preferred_athlete_ids: Collection[int],
    preferred_judge_ids: Collection[int],
) -> PriorityGroups:
    """Split athletes into preferred athletes, preferred judges who are competing, and the rest.

    Judges who are not preferred get no priority of their own.
    """
    groups = PriorityGroups(preferred=[], preferred_judges=[], everyone_else=[])
    for athlete in athletes:
        if athlete.crossfit_id in preferred_athlete_ids:
            groups.preferred.append(athlete)
        elif athlete.crossfit_id in preferred_judge_ids:
            groups.preferred_judges.append(athlete)
        else:
            groups.everyone_else.append(athlete)
    return groups
