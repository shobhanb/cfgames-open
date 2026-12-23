import {
  apiAthleteDetail,
  apiAthletePrefsOutputModel,
  apiHeatAssignmentModel,
  apiHeatsModel,
} from 'src/app/api/models';

/** One row of a heat's table. */
export interface AssignmentView {
  assignment: apiHeatAssignmentModel;
  /** The athlete's time preferences, most wanted first. */
  preferences: string;
  /** The athlete also judges in this heat, or is entered in another heat of the event. */
  athleteConflict: boolean;
  /** The judge also competes in this heat. */
  judgeConflict: boolean;
}

/** One heat card. A heat is locked or published when its first row is. */
export interface HeatView {
  heat: apiHeatsModel;
  assignments: AssignmentView[];
  locked: boolean;
  published: boolean;
}

/** The heats that share a short name, such as "Fri PM". */
export interface HeatGroup {
  shortName: string;
  heats: HeatView[];
}

export interface AssignmentTotals {
  unassignedAthletes: number;
  athletes: number;
  judges: number;
  missingAthletes: number;
  missingJudges: number;
}

export interface JudgeCount {
  judgeName: string;
  count: number;
}

export interface UnassignedAthlete {
  name: string;
  preferences: string;
}

export interface AthletePreference {
  athleteName: string;
  preferences: string[];
  firstPreference: string;
}

export interface PreferenceCount {
  heat: string;
  count: number;
}

export function matchesSearch(
  assignment: apiHeatAssignmentModel,
  searchTerm: string,
): boolean {
  const search = searchTerm.toLowerCase().trim();
  return [assignment.athlete_name, assignment.judge_name].some(
    (name) => !search || name?.toLowerCase().includes(search),
  );
}

export function groupByHeat(
  assignments: apiHeatAssignmentModel[],
): Map<string, apiHeatAssignmentModel[]> {
  return groupBy(assignments, (assignment) => assignment.heat_id);
}

/** Athletes entered in more than one of the given assignments. */
export function findDuplicateAthletes(
  assignments: apiHeatAssignmentModel[],
): Set<number> {
  const seen = new Set<number>();
  const duplicates = new Set<number>();
  for (const { athlete_crossfit_id: id } of assignments) {
    if (!id) continue;
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  return duplicates;
}

/** People who both compete and judge in one heat's assignments. */
export function findConflicts(
  assignments: apiHeatAssignmentModel[],
): Set<number> {
  const judges = new Set(assignments.map((a) => a.judge_crossfit_id));
  return new Set(
    assignments
      .map((a) => a.athlete_crossfit_id)
      .filter((id): id is number => !!id && judges.has(id)),
  );
}

/** Each athlete's preferences as text, such as "Fri PM, Sat AM". */
export function describePreferences(
  preferences: apiAthletePrefsOutputModel[],
): Map<number, string> {
  const byAthlete = groupBy(preferences, (row) => row.crossfit_id);
  return new Map(
    Array.from(byAthlete, ([crossfitId, rows]) => [
      crossfitId,
      sortPreferences(rows)
        .map((row) => row.preference)
        .join(', '),
    ]),
  );
}

export function buildHeatGroups(
  heats: apiHeatsModel[],
  assignmentsByHeat: Map<string, apiHeatAssignmentModel[]>,
  duplicateAthletes: Set<number>,
  preferencesOf: (crossfitId: number | null) => string,
): HeatGroup[] {
  const groups = groupBy(heats, (heat) => heat.short_name);
  return Array.from(groups, ([shortName, groupHeats]) => ({
    shortName,
    heats: groupHeats
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime(),
      )
      .map((heat) =>
        buildHeatView(
          heat,
          assignmentsByHeat.get(heat.id) ?? [],
          duplicateAthletes,
          preferencesOf,
        ),
      ),
  }));
}

function buildHeatView(
  heat: apiHeatsModel,
  assignments: apiHeatAssignmentModel[],
  duplicateAthletes: Set<number>,
  preferencesOf: (crossfitId: number | null) => string,
): HeatView {
  const conflicts = findConflicts(assignments);
  const has = (ids: Set<number>, id: number | null) => !!id && ids.has(id);
  return {
    heat,
    locked: assignments[0]?.is_locked ?? false,
    published: assignments[0]?.is_published ?? false,
    assignments: assignments.map((assignment) => ({
      assignment,
      preferences: preferencesOf(assignment.athlete_crossfit_id),
      athleteConflict:
        has(conflicts, assignment.athlete_crossfit_id) ||
        has(duplicateAthletes, assignment.athlete_crossfit_id),
      judgeConflict: has(conflicts, assignment.judge_crossfit_id),
    })),
  };
}

export function countAssignments(
  assignments: apiHeatAssignmentModel[],
): Omit<AssignmentTotals, 'unassignedAthletes'> {
  const athletes = assignments.map((a) => a.athlete_crossfit_id).filter(Boolean);
  const judges = assignments.map((a) => a.judge_crossfit_id).filter(Boolean);
  return {
    athletes: new Set(athletes).size,
    judges: new Set(judges).size,
    missingAthletes: assignments.length - athletes.length,
    missingJudges: assignments.length - judges.length,
  };
}

/** How often each name appears, most often first. */
export function countJudges(names: string[]): JudgeCount[] {
  const groups = groupBy(names, (name) => name);
  return Array.from(groups, ([judgeName, rows]) => ({
    judgeName,
    count: rows.length,
  })).sort((a, b) => b.count - a.count);
}

/** Every known athlete's preferences, and how many athletes put each heat first. */
export function summarizePreferences(
  preferences: apiAthletePrefsOutputModel[],
  athletes: apiAthleteDetail[],
): { athletePrefs: AthletePreference[]; summary: PreferenceCount[] } {
  const names = new Map(athletes.map((a) => [a.crossfit_id, a.name]));
  const byAthlete = groupBy(preferences, (row) => row.crossfit_id);

  const athletePrefs = Array.from(byAthlete, ([crossfitId, rows]) => {
    const wanted = sortPreferences(rows).map((row) => row.preference);
    return {
      athleteName: names.get(crossfitId),
      preferences: wanted,
      firstPreference: wanted[0],
    };
  }).filter((entry): entry is AthletePreference => !!entry.athleteName);

  const firstChoices = groupBy(athletePrefs, (entry) => entry.firstPreference);
  return {
    athletePrefs: athletePrefs.sort((a, b) =>
      a.firstPreference.localeCompare(b.firstPreference),
    ),
    summary: Array.from(firstChoices, ([heat, entries]) => ({
      heat,
      count: entries.length,
    })).sort((a, b) => b.count - a.count),
  };
}

function sortPreferences(
  rows: apiAthletePrefsOutputModel[],
): apiAthletePrefsOutputModel[] {
  return [...rows].sort((a, b) => a.preference_nbr - b.preference_nbr);
}

/** Group items by key, keeping the order in which keys and items first appear. */
function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) {
      group.push(item);
    } else {
      groups.set(key, [item]);
    }
  }
  return groups;
}
