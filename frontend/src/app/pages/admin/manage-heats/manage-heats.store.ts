import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { startWith, Subject, switchMap } from 'rxjs';
import { apiHeatAssignmentModel, apiHeatsModel } from 'src/app/api/models';
import {
  apiAthletePrefsService,
  apiHeatAssignmentsService,
  apiHeatsService,
} from 'src/app/api/services';
import { AppConfigService } from 'src/app/services/app-config.service';
import { AthleteDataService } from 'src/app/services/athlete-data.service';
import { EventService } from 'src/app/services/event.service';
import { lastLoaded, toOutcome } from 'src/app/services/load-outcome.util';
import { ToastService } from 'src/app/services/toast.service';
import {
  AssignmentTotals,
  buildHeatGroups,
  countAssignments,
  describePreferences,
  findDuplicateAthletes,
  groupByHeat,
  matchesSearch,
  UnassignedAthlete,
} from './heat-views';

/**
 * State of the manage-heats page: the selected event's heats and assignments, and the views
 * derived from them. The page provides it, so it lives as long as the page does.
 */
@Injectable()
export class ManageHeatsStore {
  private readonly apiHeats = inject(apiHeatsService);
  private readonly apiHeatAssignments = inject(apiHeatAssignmentsService);
  private readonly apiAthletePrefs = inject(apiAthletePrefsService);
  private readonly athleteData = inject(AthleteDataService);
  private readonly config = inject(AppConfigService);
  private readonly toast = inject(ToastService);

  readonly events = inject(EventService).currentYearWeekendAllEvents;

  readonly searchTerm = signal('');
  /** The person whose cells are highlighted. */
  readonly highlightedName = signal<string | null>(null);
  /** Set while an action that ends in a full reload is running. */
  readonly busy = signal(false);

  /** The event to load. A new object loads it again. */
  private readonly selection = signal<{ ordinal: number } | undefined>(
    undefined,
  );
  readonly selectedOrdinal = computed(() => this.selection()?.ordinal ?? null);

  private readonly assignmentsChanged = new Subject<void>();

  private readonly heatsLoad = rxResource({
    params: this.selection,
    stream: ({ params }) =>
      toOutcome(
        this.apiHeats.getHeatsByFilterHeatsFilterYearAffiliateIdOrdinalGet({
          year: this.config.year,
          affiliate_id: this.config.affiliateId,
          ordinal: params.ordinal,
        }),
        'Failed to load heats',
      ),
  });

  private readonly assignmentsLoad = rxResource({
    params: this.selection,
    // Fetched again after every edit, behind the rows on screen. switchMap drops a response
    // that was already on its way, because it may not include the latest edit. The resource's
    // own reload() would be ignored at that point.
    stream: () =>
      this.assignmentsChanged.pipe(
        startWith(undefined),
        switchMap(() =>
          toOutcome(
            this.apiHeatAssignments.getHeatAssignmentsListHeatAssignmentsGet(),
            'Failed to load heat assignments',
          ),
        ),
      ),
  });

  private readonly athletePrefsLoad = rxResource({
    params: this.selection,
    stream: () =>
      toOutcome(
        this.apiAthletePrefs.getAllAthletePrefsAthletePrefsAllGet({
          year: this.config.year,
          affiliate_id: this.config.affiliateId,
        }),
        'Failed to load athlete preferences',
      ),
  });

  private readonly loads = [
    this.heatsLoad,
    this.assignmentsLoad,
    this.athletePrefsLoad,
  ];

  readonly heats = lastLoaded(this.heatsLoad, [], this.selectedOrdinal);
  /** Every assignment the API returns, including those of other events. */
  readonly assignments = lastLoaded(this.assignmentsLoad, []);
  readonly athletePrefs = lastLoaded(this.athletePrefsLoad, []);

  readonly loading = computed(
    () => this.busy() || this.loads.some((load) => load.isLoading()),
  );
  readonly dataLoaded = computed(() => !!this.selection() && !this.loading());

  /** The most important request that failed. Without heats, the rest does not matter. */
  private readonly failedLoad = computed(() =>
    this.loads.map((load) => load.value()).find((outcome) => outcome?.failure),
  );

  readonly eventAssignments = computed(() => {
    const heatIds = new Set(this.heats().map((heat) => heat.id));
    return this.assignments().filter((a) => heatIds.has(a.heat_id));
  });

  private readonly visibleAssignments = computed(() =>
    groupByHeat(
      this.eventAssignments().filter((a) =>
        matchesSearch(a, this.searchTerm()),
      ),
    ),
  );

  readonly heatsWithAssignments = computed(() => {
    const byHeat = groupByHeat(this.eventAssignments());
    return this.heats().filter((heat) => byHeat.has(heat.id));
  });

  readonly allLocked = computed(() =>
    this.everyHeat((assignment) => assignment.is_locked),
  );

  readonly allPublished = computed(() =>
    this.everyHeat((assignment) => assignment.is_published),
  );

  private readonly preferenceText = computed(() =>
    describePreferences(this.athletePrefs()),
  );

  readonly heatGroups = computed(() => {
    const searching = this.searchTerm().trim() !== '';
    const assignmentsByHeat = this.visibleAssignments();
    return buildHeatGroups(
      searching
        ? this.heats().filter((heat) => assignmentsByHeat.has(heat.id))
        : this.heats(),
      assignmentsByHeat,
      findDuplicateAthletes(this.eventAssignments()),
      (crossfitId) => this.preferencesOf(crossfitId),
    );
  });

  readonly unassignedAthletes = computed<UnassignedAthlete[]>(() => {
    const assigned = new Set(
      this.eventAssignments().map((a) => a.athlete_crossfit_id),
    );
    return this.athleteData
      .athleteData()
      .filter((athlete) => !assigned.has(athlete.crossfit_id))
      .map((athlete) => ({
        name: athlete.name,
        preferences: this.preferencesOf(athlete.crossfit_id),
      }));
  });

  readonly totals = computed<AssignmentTotals>(() => ({
    ...countAssignments(this.eventAssignments()),
    unassignedAthletes: this.unassignedAthletes().length,
  }));

  constructor() {
    effect(() => {
      const failure = this.failedLoad()?.failure;
      if (failure) this.toast.showToast(failure, 'danger');
    });
  }

  /** The rows shown for a heat: all of them, or the ones that match the search. */
  assignmentsShownFor(heat: apiHeatsModel): apiHeatAssignmentModel[] {
    return this.visibleAssignments().get(heat.id) ?? [];
  }

  isLocked(heat: apiHeatsModel): boolean {
    return this.assignmentsShownFor(heat)[0]?.is_locked ?? false;
  }

  selectEvent(ordinal: number): void {
    this.selection.set({ ordinal });
  }

  /** Load everything for the selected event again, showing the spinner meanwhile. */
  reload(): void {
    this.selection.update((selection) => selection && { ...selection });
  }

  /** Fetch the assignments again while the current ones stay on screen. */
  refreshAssignments(): void {
    this.assignmentsChanged.next();
  }

  private preferencesOf(crossfitId: number | null): string {
    if (!crossfitId) return '';
    return this.preferenceText().get(crossfitId) ?? 'No preferences';
  }

  /** Whether the first row shown for every heat that has assignments passes the check. */
  private everyHeat(
    check: (assignment: apiHeatAssignmentModel) => boolean,
  ): boolean {
    const heats = this.heatsWithAssignments();
    return (
      heats.length > 0 &&
      heats.every((heat) => {
        const [first] = this.assignmentsShownFor(heat);
        return !!first && check(first);
      })
    );
  }
}
