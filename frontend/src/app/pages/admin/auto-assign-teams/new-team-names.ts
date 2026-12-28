import { apiAutoTeamAssignmentOutput } from 'src/app/api/models';

const MAX_TEAM_NAME_LENGTH = 60;
/** The same pattern as the backend and TeamNamePipe, which hides a leading "1. ". */
const LEADING_NUMBER = /^\s*\d+\.?\s*/;
/**
 * Copied from backend/app/cf_games/constants.py IGNORE_TEAMS. That list is the source.
 */
const IGNORE_TEAMS = ['Short-put Bai-kar', 'Admin', 'Coaches', 'Other', 'zz'];

/** Trim and collapse whitespace, the same as the backend. */
export function cleanTeamName(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .join(' ');
}

/** The name as the leaderboard shows it, ignoring case. Two names with one key look the same. */
export function teamNameKey(name: string): string {
  return cleanTeamName(name).replace(LEADING_NUMBER, '').toLowerCase();
}

/**
 * A sentence to show for a name typed as a new team, or null when it can be added.
 * `existing` is every gym team, including the source. `added` is names already chosen.
 * `source` is required because an exact match with the source is a different error
 * from a near-duplicate of another existing team.
 */
export function newTeamNameProblem(
  name: string,
  existing: string[],
  added: string[],
  source: string,
): string | null {
  const resolved = existing.includes(name) ? name : cleanTeamName(name);
  if (resolved === source) {
    return 'The team you assign from cannot also be a team you assign to.';
  }
  if (existing.includes(resolved)) {
    return null;
  }

  const key = teamNameKey(resolved);
  if (!key) {
    return 'A team name needs more than a number or spaces.';
  }
  if (resolved.length > MAX_TEAM_NAME_LENGTH) {
    return `Team names can have at most ${MAX_TEAM_NAME_LENGTH} characters.`;
  }

  const existingMatch = lastNameByKey(existing).get(key);
  if (existingMatch !== undefined) {
    return `"${resolved}" looks the same as the team "${existingMatch}". Choose that team instead.`;
  }

  const addedMatch = firstNameByKey(added, existing).get(key);
  if (addedMatch !== undefined) {
    return `"${resolved}" and "${addedMatch}" would look the same on the leaderboard.`;
  }
  return null;
}

/** True when scoring skips this team. The backend IGNORE_TEAMS list is the source. */
export function isLeftOutOfScoring(name: string): boolean {
  return IGNORE_TEAMS.includes(name);
}

/** Assignment totals in target order, including teams that received nobody. */
export function countByTeam(
  results: apiAutoTeamAssignmentOutput[],
  targets: string[],
): { team: string; count: number }[] {
  return targets.map((team) => ({
    team,
    count: results.filter((result) => result.team_name === team).length,
  }));
}

function lastNameByKey(names: string[]): Map<string, string> {
  const byKey = new Map<string, string>();
  for (const name of names) {
    byKey.set(teamNameKey(name), name);
  }
  return byKey;
}

function firstNameByKey(names: string[], existing: string[]): Map<string, string> {
  const byKey = new Map<string, string>();
  for (const raw of names) {
    const name = existing.includes(raw) ? raw : cleanTeamName(raw);
    const key = teamNameKey(name);
    if (key && !byKey.has(key)) {
      byKey.set(key, name);
    }
  }
  return byKey;
}
