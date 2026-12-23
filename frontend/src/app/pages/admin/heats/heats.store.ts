import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { apiEventsModel } from 'src/app/api/models';
import { apiHeatsService, apiHeatsSetupService } from 'src/app/api/services';
import { AppConfigService } from 'src/app/services/app-config.service';
import { EventService } from 'src/app/services/event.service';
import { lastLoaded, toOutcome } from 'src/app/services/load-outcome.util';
import { ToastService } from 'src/app/services/toast.service';
import { compareSetups, groupHeatsBySession } from './heat-sessions';

/** State of the heat management page: the gym's weekly setup and the selected event's heats. */
@Injectable()
export class HeatsStore {
  private readonly apiHeats = inject(apiHeatsService);
  private readonly apiHeatsSetup = inject(apiHeatsSetupService);
  private readonly config = inject(AppConfigService);
  private readonly toast = inject(ToastService);

  readonly events = inject(EventService).currentYearWeekendAllEvents;

  readonly selectedEvent = signal<apiEventsModel | null>(null);

  private readonly setupsVersion = signal(0);
  private readonly heatsVersion = signal(0);

  private readonly setupsLoad = rxResource({
    params: this.setupsVersion,
    stream: () =>
      toOutcome(
        this.apiHeatsSetup.getHeatsSetupByAffiliateIdHeatsSetupAffiliateAffiliateIdGet(
          { affiliate_id: this.config.affiliateId },
        ),
        'Error loading heats setup',
      ),
  });

  private readonly heatsLoad = rxResource({
    params: () => {
      const ordinal = this.selectedEvent()?.ordinal;
      return ordinal ? { ordinal, version: this.heatsVersion() } : undefined;
    },
    stream: ({ params }) =>
      toOutcome(
        this.apiHeats.getHeatsByFilterHeatsFilterYearAffiliateIdOrdinalGet({
          affiliate_id: this.config.affiliateId,
          year: this.config.year,
          ordinal: params.ordinal,
        }),
        'Error loading heats',
      ),
  });

  private readonly loadedSetups = lastLoaded(this.setupsLoad, []);
  readonly setups = computed(() => [...this.loadedSetups()].sort(compareSetups));
  readonly heats = lastLoaded(
    this.heatsLoad,
    [],
    () => this.selectedEvent()?.ordinal,
  );
  readonly sessions = computed(() => groupHeatsBySession(this.heats()));
  readonly loading = this.heatsLoad.isLoading;

  constructor() {
    for (const load of [this.setupsLoad, this.heatsLoad]) {
      effect(() => {
        const failure = load.value()?.failure;
        if (failure) this.toast.showToast(failure, 'danger');
      });
    }
  }

  reloadSetups(): void {
    this.setupsVersion.update((version) => version + 1);
  }

  reloadHeats(): void {
    this.heatsVersion.update((version) => version + 1);
  }
}
