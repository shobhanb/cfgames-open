import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonSkeletonText,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { openOutline, trophyOutline } from 'ionicons/icons';
import { apiLeaderboardScoreModel } from 'src/app/api/models';
import { apiScoreService } from 'src/app/api/services';
import { AppConfigService } from 'src/app/services/app-config.service';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AuthService } from 'src/app/services/auth.service';
import { EventService } from 'src/app/services/event.service';
import { ScoreFilterService } from 'src/app/services/score-filter.service';
import { ToastService } from 'src/app/services/toast.service';
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';
import { TeamNamePipe } from 'src/app/pipes/team-name.pipe';

@Component({
  selector: 'app-leaderboard',
  templateUrl: './leaderboard.page.html',
  styleUrls: ['./leaderboard.page.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    PageToolbarComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    TeamNamePipe,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonButton,
    IonIcon,
    IonList,
    IonItem,
    IonNote,
    IonSkeletonText,
  ],
})
export class LeaderboardPage {
  private readonly eventService = inject(EventService);
  private readonly toastService = inject(ToastService);
  private readonly apiScore = inject(apiScoreService);
  private readonly config = inject(AppConfigService);
  readonly scoreFilter = inject(ScoreFilterService);
  readonly authService = inject(AuthService);

  readonly year = input.required<number, string | number>({
    transform: numberAttribute,
  });
  readonly ordinal = input.required<number, string | number>({
    transform: numberAttribute,
  });

  readonly selectedTop3 = signal(true);

  readonly ageCategories = computed(() =>
    this.scoreFilter.getAgeCategories(this.year()),
  );

  private readonly event = computed(
    () => this.eventService.eventMap().get(`${this.year()}-${this.ordinal()}`),
  );

  readonly eventLabel = computed(() => this.event() ?? 'Event');

  readonly movementStandardsLink = computed(() =>
    this.eventService.getEventCrossfitLink(this.event() || '25.1'),
  );

  private readonly scores = rxResource({
    params: () => ({
      year: this.year(),
      ordinal: this.ordinal(),
      affiliateId: this.config.affiliateId,
    }),
    stream: ({ params }) =>
      this.apiScore.getLeaderboardScoresScoreLeaderboardGet({
        affiliate_id: params.affiliateId,
        year: params.year,
        ordinal: params.ordinal,
      }),
  });

  readonly dataLoaded = computed(
    () =>
      this.scores.status() === 'resolved' || this.scores.status() === 'error',
  );

  private readonly leaderboard = computed(
    () => this.scores.value() ?? ([] as apiLeaderboardScoreModel[]),
  );

  private readonly filteredLeaderboard = computed(() => {
    const filter = this.scoreFilter.filter();
    const top3Only = this.selectedTop3();
    return this.leaderboard().filter(
      (value) =>
        value.gender === filter.gender &&
        value.age_category === filter.ageCategory &&
        (top3Only ? value.affiliate_rank <= 3 : true),
    );
  });

  readonly leaderboardRX = computed(() =>
    this.filteredLeaderboard()
      .filter((value) => value.affiliate_scaled === 'RX')
      .sort((a, b) => a.affiliate_rank - b.affiliate_rank),
  );

  readonly leaderboardScaled = computed(() =>
    this.filteredLeaderboard()
      .filter((value) => value.affiliate_scaled === 'Scaled')
      .sort((a, b) => a.affiliate_rank - b.affiliate_rank),
  );

  readonly podiumAthletes = computed(() =>
    this.leaderboardRX()
      .filter((a) => a.affiliate_rank <= 3)
      .slice(0, 3),
  );

  readonly hasResults = computed(
    () =>
      this.leaderboardRX().length > 0 || this.leaderboardScaled().length > 0,
  );

  constructor() {
    addIcons({ openOutline, trophyOutline });

    effect(() => {
      const year = this.year();
      untracked(() => {
        const filter = this.scoreFilter.filter();
        const validCategory = this.scoreFilter.validateCategory(
          filter.ageCategory,
          year,
        );
        if (validCategory !== filter.ageCategory) {
          this.scoreFilter.setFilter({ ageCategory: validCategory });
        }
      });
    });

    effect(() => {
      if (this.eventService.eventsLoaded() && !this.event()) {
        this.toastService.show404();
      }
    });

    effect(() => {
      const err = this.scores.error();
      if (!err) {
        return;
      }
      console.error(err);
      this.toastService.showError(
        'Error fetching leaderboard scores: ' +
          (apiErrorDetail(err) ||
            apiErrorStatusText(err, 'Check backend is running.')),
      );
    });
  }

  handleRefresh(event: CustomEvent) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
    this.scores.reload();
    (event.target as HTMLIonRefresherElement).complete();
  }

  onSelectionChanged(
    event: CustomEvent,
    type: 'gender' | 'ageCategory' | 'top3',
  ) {
    if (type === 'gender') {
      this.scoreFilter.setFilter({ gender: event.detail.value });
    } else if (type === 'ageCategory') {
      this.scoreFilter.setFilter({ ageCategory: event.detail.value });
    } else if (type === 'top3') {
      this.selectedTop3.set(event.detail.value === 'Top3');
    }
  }

  categoryLabel(category: string): string {
    return category.replace('Masters ', '');
  }

  isCurrentUser(item: apiLeaderboardScoreModel): boolean {
    return (
      item.crossfit_id === this.authService.userCustomClaims()?.crossfit_id
    );
  }
}
