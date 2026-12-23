import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { defer, delay, of, throwError, timer } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import {
  apiAthleteDetail,
  apiAthletePrefsOutputModel,
  apiEventsModel,
  apiHeatAssignmentModel,
  apiHeatsModel,
  apiHeatsSetupModel,
  apiJudgeAvailabilityModel,
  apiJudgesModel,
} from 'src/app/api/models';

export const CFMF_AFFILIATE_ID = 31316;
export const YEAR = 2026;

/** Heat IDs in tests read "Fri 17:30" so that failures are easy to follow. */
export function fakeHeat(
  shortName: string,
  time: string,
  overrides: Partial<apiHeatsModel> = {},
): apiHeatsModel {
  const dates: Record<string, string> = {
    Thu: '2026-02-26',
    Fri: '2026-02-27',
    Sat: '2026-02-28',
    Sun: '2026-03-01',
    Mon: '2026-03-02',
  };
  const day = shortName.split(' ')[0];
  return {
    id: `${day} ${time}`,
    short_name: shortName,
    start_time: `${dates[day]}T${time}:00`,
    affiliate_id: CFMF_AFFILIATE_ID,
    year: YEAR,
    ordinal: 1,
    max_athletes: 10,
    ...overrides,
  };
}

export function fakeAssignment(
  heat: apiHeatsModel,
  athlete: apiAthleteDetail | null,
  judge: apiJudgesModel | null = null,
  overrides: Partial<apiHeatAssignmentModel> = {},
): apiHeatAssignmentModel {
  return {
    id: `${heat.id} ${athlete?.name ?? judge?.name ?? 'empty'}`,
    heat_id: heat.id,
    athlete_crossfit_id: athlete?.crossfit_id ?? null,
    athlete_name: athlete?.name ?? null,
    judge_crossfit_id: judge?.crossfit_id ?? null,
    judge_name: judge?.name ?? null,
    preference_nbr: athlete ? 1 : null,
    is_locked: false,
    is_published: false,
    ...overrides,
  };
}

export function fakeAthlete(
  crossfitId: number,
  name: string,
  overrides: Partial<apiAthleteDetail> = {},
): apiAthleteDetail {
  return {
    crossfit_id: crossfitId,
    name,
    affiliate_id: CFMF_AFFILIATE_ID,
    affiliate_name: 'CrossFit Monkey Flag',
    year: YEAR,
    age_category: 'Open',
    gender: 'F',
    judge: false,
    nth: 1,
    team_name: 'Red',
    team_role: 0,
    ...overrides,
  };
}

export function fakeJudge(
  crossfitId: number,
  name: string,
  overrides: Partial<apiJudgesModel> = {},
): apiJudgesModel {
  return {
    id: `judge ${crossfitId}`,
    crossfit_id: crossfitId,
    name,
    affiliate_id: CFMF_AFFILIATE_ID,
    preferred: false,
    ...overrides,
  };
}

export function fakePreferences(
  athlete: apiAthleteDetail,
  ...preferences: string[]
): apiAthletePrefsOutputModel[] {
  return preferences.map((preference, index) => ({
    crossfit_id: athlete.crossfit_id,
    name: athlete.name,
    preference,
    preference_nbr: index,
  }));
}

/**
 * An in-memory heats backend for component and store tests.
 *
 * It answers the requests the heat pages make and keeps the changes, so a test can click
 * through a page and see what a real reload would show. `requests` holds every call made.
 */
export class FakeHeatsApi {
  events: apiEventsModel[] = [
    { year: YEAR, ordinal: 1, event: '26.1', start_date: '2026-02-26T00:00:00' },
    { year: YEAR, ordinal: 2, event: '26.2', start_date: '2026-03-05T00:00:00' },
  ];
  heats: apiHeatsModel[] = [];
  heatsSetup: apiHeatsSetupModel[] = [];
  assignments: apiHeatAssignmentModel[] = [];
  athletes: apiAthleteDetail[] = [];
  preferences: apiAthletePrefsOutputModel[] = [];
  judges: apiJudgesModel[] = [];
  availability: apiJudgeAvailabilityModel[] = [];

  /** Milliseconds to hold back the answer to requests that start with "METHOD path". */
  readonly delays = new Map<string, number>();

  /** "METHOD path body", oldest first. */
  readonly requests: string[] = [];

  private readonly failures: Array<{ match: string; detail?: string }> = [];
  private createdCount = 0;

  /** Everything except the requests a page makes to load its data. */
  get changes(): string[] {
    return this.requests.filter((request) => !request.startsWith('GET '));
  }

  /** Make the next request whose "METHOD path" contains `match` fail. */
  failNext(match: string, detail?: string): void {
    this.failures.push({ match, detail });
  }

  readonly interceptor: HttpInterceptorFn = (request) => {
    const url = request.urlWithParams.replace(/^https?:\/\/[^/]+/, '');
    const path = decodeURIComponent(url);
    const body = request.body ? ` ${JSON.stringify(this.parseBody(request))}` : '';
    this.requests.push(`${request.method} ${path}${body}`);

    const failure = this.failures.findIndex(({ match }) =>
      `${request.method} ${path}`.includes(match),
    );
    if (failure >= 0) {
      const [{ detail }] = this.failures.splice(failure, 1);
      return timer(0).pipe(
        switchMap(() =>
          throwError(
            () =>
              new HttpErrorResponse({
                status: detail ? 409 : 500,
                error: detail ? { detail } : 'Internal Server Error',
                url: path,
              }),
          ),
        ),
      );
    }

    const held = Array.from(this.delays).find(([match]) =>
      `${request.method} ${path}`.startsWith(match),
    );
    // The server answers with what it has now, however long the answer takes to arrive.
    return defer(() => {
      const segments = url.split('?')[0].split('/').slice(1).map(decodeURIComponent);
      // Real responses are parsed from text, so callers never share objects with the server.
      const answer = structuredClone(this.answer(request, segments));
      return of(new HttpResponse({ status: 200, body: answer, url: path }));
    }).pipe(delay(held?.[1] ?? 0));
  };

  private parseBody(request: HttpRequest<unknown>): Record<string, unknown> {
    return typeof request.body === 'string'
      ? JSON.parse(request.body)
      : (request.body as Record<string, unknown>);
  }

  private answer(request: HttpRequest<unknown>, segments: string[]): unknown {
    const body = request.body ? this.parseBody(request) : {};
    const route = `${request.method} /${segments.join('/')}`;
    const lastSegment = segments[segments.length - 1];

    if (route.startsWith('GET /heats/filter/')) {
      const ordinal = Number(lastSegment);
      return this.heats
        .filter((heat) => heat.ordinal === ordinal)
        .sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    switch (route) {
      case 'GET /cfevents/':
      case 'GET /cfevents/all':
        return this.events;
      case 'GET /athlete/detail/all':
        return this.athletes;
      case 'GET /athlete-prefs/all':
        return this.preferences;
      case 'GET /judges/all':
        return this.judges;
      case 'GET /judge-availability/':
        return this.availability;
      case 'GET /heat_assignments/':
        return this.assignments;
      case `GET /heats_setup/affiliate/${CFMF_AFFILIATE_ID}`:
        return this.heatsSetup;
      case 'POST /heats/toggle-locked':
        return this.setFlag(body['heat_id'], { is_locked: body['locked'] as boolean });
      case 'POST /heats/toggle-published':
        return this.setFlag(body['heat_id'], { is_published: body['published'] as boolean });
      case 'POST /heats/generate':
        return this.generateHeats();
      case 'POST /heats/':
        return this.createHeat(body as unknown as apiHeatsModel);
      case 'DELETE /heats/bulk':
        return this.deleteAllHeats(Number(request.params.get('ordinal')));
      case 'POST /heat_assignments/':
        return this.createAssignment(body as Partial<apiHeatAssignmentModel>);
      case 'POST /heat_assignments/assign-athletes':
        return this.assignAthletes();
      case 'POST /heat_assignments/assign-judges':
        return this.assignJudges();
      case 'POST /heat_assignments/delete-unlocked':
        return this.deleteUnlocked();
    }
    if (segments[0] === 'heats_setup') {
      return this.patch(this.heatsSetup, segments[1], body);
    }
    if (segments[0] === 'heats') {
      const heat = this.heats.find((candidate) => candidate.start_time === lastSegment);
      if (request.method === 'DELETE') {
        this.heats = this.heats.filter((candidate) => candidate !== heat);
        return null;
      }
      return Object.assign(heat!, body);
    }
    if (segments[0] === 'heat_assignments') {
      const [, id, clear] = segments;
      if (request.method === 'DELETE') {
        this.assignments = this.assignments.filter((row) => row.id !== id);
        return null;
      }
      if (clear === 'clear-athlete') {
        return this.patch(this.assignments, id, {
          athlete_crossfit_id: null,
          athlete_name: null,
          preference_nbr: null,
        });
      }
      if (clear === 'clear-judge') {
        return this.patch(this.assignments, id, { judge_crossfit_id: null, judge_name: null });
      }
      return this.patch(this.assignments, id, body);
    }
    throw new Error(`FakeHeatsApi has no answer for ${route}`);
  }

  private patch<T extends { id: string }>(rows: T[], id: string, changes: object): T {
    const row = rows.find((candidate) => candidate.id === id);
    if (!row) throw new Error(`FakeHeatsApi has no row ${id}`);
    return Object.assign(row, changes);
  }

  private setFlag(heatId: unknown, flag: Partial<apiHeatAssignmentModel>) {
    const rows = this.assignments.filter((row) => row.heat_id === heatId);
    rows.forEach((row) => Object.assign(row, flag));
    return { updated_count: rows.length, message: 'ok' };
  }

  private createAssignment(fields: Partial<apiHeatAssignmentModel>): apiHeatAssignmentModel {
    const row: apiHeatAssignmentModel = {
      id: `created ${++this.createdCount}`,
      heat_id: '',
      athlete_crossfit_id: null,
      athlete_name: null,
      judge_crossfit_id: null,
      judge_name: null,
      preference_nbr: null,
      is_locked: false,
      is_published: false,
      ...fields,
    };
    this.assignments.push(row);
    return row;
  }

  /** Puts every athlete without a heat in the event's first heat. The real rules are tested in the backend. */
  private assignAthletes() {
    const eventHeats = this.heats.filter((heat) => heat.ordinal === 1);
    const eventHeatIds = new Set(eventHeats.map((heat) => heat.id));
    const placed = new Set(
      this.assignments
        .filter((row) => eventHeatIds.has(row.heat_id))
        .map((row) => row.athlete_crossfit_id),
    );
    const waiting = this.athletes.filter((athlete) => !placed.has(athlete.crossfit_id));
    waiting.forEach((athlete) =>
      this.createAssignment({
        heat_id: eventHeats[0].id,
        athlete_crossfit_id: athlete.crossfit_id,
        athlete_name: athlete.name,
        preference_nbr: 1,
      }),
    );
    return {
      heats_processed: eventHeats.length,
      athletes_assigned: waiting.length,
      skipped_athletes: [{ crossfit_id: 1, name: 'Skipped', reason: 'Not available' }],
    };
  }

  private assignJudges() {
    const judge = this.judges[0];
    const open = this.assignments.filter(
      (row) => row.athlete_crossfit_id && !row.judge_crossfit_id,
    );
    open.slice(0, 1).forEach((row) =>
      Object.assign(row, { judge_crossfit_id: judge.crossfit_id, judge_name: judge.name }),
    );
    return { heats_processed: this.heats.length, judges_assigned: Math.min(open.length, 1) };
  }

  private deleteUnlocked() {
    const before = this.assignments.length;
    this.assignments = this.assignments.filter((row) => row.is_locked);
    return {
      deleted_count: before - this.assignments.length,
      heats_found: this.heats.length,
      message: 'ok',
    };
  }

  private createHeat(fields: apiHeatsModel): apiHeatsModel {
    const heat = { ...fields, id: `created ${++this.createdCount}` };
    this.heats.push(heat);
    return heat;
  }

  private generateHeats(): apiHeatsModel[] {
    const created = this.heatsSetup.map((setup) =>
      fakeHeat(setup.short_name, setup.start_time.slice(0, 5), {
        max_athletes: setup.max_athletes,
      }),
    );
    this.heats.push(...created);
    return created;
  }

  private deleteAllHeats(ordinal: number) {
    const before = this.heats.length;
    this.heats = this.heats.filter((heat) => heat.ordinal !== ordinal);
    return { deleted_count: before - this.heats.length };
  }
}
