import { apiHeatsModel, apiHeatsSetupModel } from 'src/app/api/models';

/** Heats that share a short name, such as "Fri PM", in start-time order. */
export interface HeatSession {
  shortName: string;
  heats: apiHeatsModel[];
}

export function groupHeatsBySession(heats: apiHeatsModel[]): HeatSession[] {
  const sessions = new Map<string, apiHeatsModel[]>();
  for (const heat of heats) {
    const session = sessions.get(heat.short_name);
    if (session) {
      session.push(heat);
    } else {
      sessions.set(heat.short_name, [heat]);
    }
  }
  return Array.from(sessions, ([shortName, sessionHeats]) => ({
    shortName,
    heats: sessionHeats.sort((a, b) =>
      a.start_time.localeCompare(b.start_time),
    ),
  }));
}

/** Order setup lines as the weekend runs: by day, then morning before evening, then start time. */
export function compareSetups(
  a: apiHeatsSetupModel,
  b: apiHeatsSetupModel,
): number {
  return (
    dayRank(a.short_name) - dayRank(b.short_name) ||
    sessionRank(a) - sessionRank(b) ||
    a.start_time.localeCompare(b.start_time)
  );
}

/** Position in a weekend that starts on Thursday. Monday and unknown names come last. */
function dayRank(shortName: string): number {
  const rank = ['thu', 'fri', 'sat', 'sun'].findIndex((day) =>
    shortName.toLowerCase().includes(day),
  );
  return rank < 0 ? 99 : rank;
}

/** 0 for a morning session and 1 for an evening one, from the start time if the name has neither. */
function sessionRank({ short_name, start_time }: apiHeatsSetupModel): number {
  const name = short_name.toLowerCase();
  if (name.includes('am')) return 0;
  if (name.includes('pm')) return 1;
  const hour = parseInt(start_time.substring(0, 2), 10);
  if (Number.isNaN(hour)) return 2;
  return hour < 12 ? 0 : 1;
}
