"""Choosing a heat for one athlete."""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from uuid import UUID

from .athlete_preferences import NOT_AVAILABLE
from .data import AthletePreferences, ExistingAssignment, HeatSlot
from .time_slots import is_within_time_buffer


@dataclass(frozen=True, slots=True)
class AthletePlacement:
    crossfit_id: int
    athlete_name: str
    heat: HeatSlot
    # 0 for a preferred athlete placed by start time, otherwise 1 for a first choice and so on.
    preference_nbr: int
    # The requested time, when that is how the heat was chosen.
    matched_start_time: str | None = None


class HeatCapacity:
    """How full each heat is, counting the athletes placed so far in this pass."""

    def __init__(self, heats: Iterable[HeatSlot], existing: Iterable[ExistingAssignment]) -> None:
        self._athlete_counts: dict[UUID, int] = {heat.id: 0 for heat in heats}
        for assignment in existing:
            if assignment.athlete_crossfit_id:
                self._athlete_counts[assignment.heat_id] += 1

    def has_space(self, heat: HeatSlot) -> bool:
        return heat.max_athletes is None or self._athlete_counts[heat.id] < heat.max_athletes

    def add_athlete(self, heat: HeatSlot) -> None:
        self._athlete_counts[heat.id] += 1


def build_heats_by_preference_index(heats: Iterable[HeatSlot]) -> dict[str, list[HeatSlot]]:
    """Index heats by lower-case short name, keeping their order."""
    index: dict[str, list[HeatSlot]] = {}
    for heat in heats:
        index.setdefault(heat.short_name.lower(), []).append(heat)
    return index


def assign_preferred_athlete_to_heat(
    athlete: AthletePreferences,
    preferred_start_time: str,
    heats: Sequence[HeatSlot],
    capacity: HeatCapacity,
) -> AthletePlacement | None:
    """Place a preferred athlete in the earliest heat with space near their requested time.

    Their ordinary time preferences are not used, so they stay unplaced if no heat fits.
    """
    matching_heats = [heat for heat in heats if is_within_time_buffer(heat.start_time, preferred_start_time)]
    for heat in matching_heats:
        if capacity.has_space(heat):
            capacity.add_athlete(heat)
            return AthletePlacement(
                crossfit_id=athlete.crossfit_id,
                athlete_name=athlete.name,
                heat=heat,
                preference_nbr=0,
                matched_start_time=preferred_start_time,
            )
    return None


def assign_athlete_to_heat(
    athlete: AthletePreferences,
    heats_by_preference: Mapping[str, Sequence[HeatSlot]],
    capacity: HeatCapacity,
) -> AthletePlacement | None:
    """Place an athlete in the earliest heat with space for their most wanted preference."""
    for preference in sorted(athlete.preferences, key=lambda item: item.preference_nbr):
        if preference.preference == NOT_AVAILABLE:
            continue
        for heat in heats_by_preference.get(preference.preference.lower(), []):
            if capacity.has_space(heat):
                capacity.add_athlete(heat)
                return AthletePlacement(
                    crossfit_id=athlete.crossfit_id,
                    athlete_name=athlete.name,
                    heat=heat,
                    preference_nbr=preference.preference_nbr + 1,
                )
    return None
