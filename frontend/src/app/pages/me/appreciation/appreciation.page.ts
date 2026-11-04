import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  IonAccordion,
  IonAccordionGroup,
  IonButton,
  IonChip,
  IonContent,
  IonFab,
  IonFabButton,
  IonFabList,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  globeOutline,
  peopleCircleOutline,
  peopleOutline,
} from 'ionicons/icons';
import { forkJoin, from, switchMap } from 'rxjs';
import {
  apiAppreciationModel,
  apiAppreciationStatusModel,
} from 'src/app/api/models';
import {
  apiAppreciationService,
  apiAppreciationStatusService,
} from 'src/app/api/services';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { AthleteDataService } from 'src/app/services/athlete-data.service';
import { EventService } from 'src/app/services/event.service';
import { ToastService } from 'src/app/services/toast.service';
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';

@Component({
  selector: 'app-appreciation',
  templateUrl: './appreciation.page.html',
  styleUrls: ['./appreciation.page.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    PageToolbarComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    RouterLink,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    IonChip,
    IonButton,
    IonIcon,
    IonAccordion,
    IonAccordionGroup,
    IonFab,
    IonFabButton,
    IonFabList,
    IonSkeletonText,
  ],
})
export class AppreciationPage {
  private readonly apiAppreciation = inject(apiAppreciationService);
  private readonly apiAppreciationStatus = inject(apiAppreciationStatusService);
  private readonly toastService = inject(ToastService);
  private readonly config = inject(AppConfigService);
  readonly eventService = inject(EventService);
  readonly athleteDataService = inject(AthleteDataService);

  private readonly reloadTick = signal(0);

  private readonly data = rxResource({
    params: () => ({
      year: this.config.year,
      affiliateId: this.config.affiliateId,
      tick: this.reloadTick(),
    }),
    stream: ({ params }) =>
      from(this.athleteDataService.getData().catch(() => undefined)).pipe(
        switchMap(() =>
          forkJoin({
            appreciations: this.apiAppreciation.getMyAppreciationAppreciationGet(
              { year: params.year },
            ),
            status:
              this.apiAppreciationStatus.getOpenAppreciationStatusAppreciationStatusGet(
                {
                  affiliate_id: params.affiliateId,
                  year: params.year,
                },
              ),
          }),
        ),
      ),
  });

  readonly dataLoaded = computed(
    () =>
      this.data.status() === 'resolved' || this.data.status() === 'error',
  );

  readonly appreciations = computed(() =>
    [...(this.data.value()?.appreciations ?? [])].sort((a, b) => {
      if (a.year !== b.year) {
        return b.year - a.year;
      }
      return b.ordinal - a.ordinal;
    }),
  );

  private readonly appreciationStatus = computed(
    () => this.data.value()?.status ?? ([] as apiAppreciationStatusModel[]),
  );

  readonly availableEvents = computed(() =>
    this.appreciationStatus().filter(
      (status) =>
        !this.appreciations().some(
          (appreciation) =>
            appreciation.year === status.year &&
            appreciation.ordinal === status.ordinal,
        ),
    ),
  );

  readonly headerContent = computed(() =>
    this.availableEvents().length > 0
      ? 'Tap + to cast appreciation for an open event.'
      : 'No open events for appreciation right now.',
  );

  readonly hasVotes = computed(() => this.appreciations().length > 0);

  constructor() {
    addIcons({
      peopleCircleOutline,
      globeOutline,
      addOutline,
      peopleOutline,
    });

    effect(() => {
      const err = this.data.error();
      if (!err) {
        return;
      }
      console.error(err);
      this.toastService.showError(
        'Failed to load appreciation data: ' +
          (apiErrorDetail(err) ||
            apiErrorStatusText(err, 'Check backend is running.')),
      );
    });
  }

  ionViewWillEnter() {
    this.reloadTick.update((n) => n + 1);
  }

  handleRefresh(event: CustomEvent) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
    this.reloadTick.update((n) => n + 1);
    (event.target as HTMLIonRefresherElement).complete();
  }

  isOpen(ordinal: number, year: number): boolean {
    return this.appreciationStatus().some(
      (s) => s.ordinal === ordinal && s.year === year,
    );
  }

  eventLabel(ordinal: number, year: number): string {
    return (
      this.eventService.getWeekendEventName(ordinal, year) ??
      `${year}.${ordinal}`
    );
  }

  athleteName(crossfitId: number): string {
    return this.athleteDataService.getAthleteName(crossfitId) ?? 'Unknown';
  }

  onClickDelete(appreciation: apiAppreciationModel) {
    this.apiAppreciation
      .deleteMyAppreciationAppreciationDelete({
        year: appreciation.year,
        ordinal: appreciation.ordinal,
      })
      .subscribe({
        next: () => {
          this.toastService.showSuccess('Appreciation deleted successfully');
          this.reloadTick.update((n) => n + 1);
        },
        error: (error) => {
          console.error(error);
          this.toastService.showError(
            'Failed to delete appreciation: ' +
              (apiErrorDetail(error) ||
                apiErrorStatusText(error, 'Please try again.')),
          );
        },
      });
  }
}
