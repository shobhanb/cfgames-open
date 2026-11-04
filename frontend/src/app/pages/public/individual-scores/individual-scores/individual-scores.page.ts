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
  IonAccordion,
  IonAccordionGroup,
  IonChip,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonSkeletonText,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { trophyOutline } from 'ionicons/icons';
import { apiIndividualScoreModel } from 'src/app/api/models';
import { apiScoreService } from 'src/app/api/services';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { AuthService } from 'src/app/services/auth.service';
import { EventService } from 'src/app/services/event.service';
import { HelperFunctionsService } from 'src/app/services/helper-functions.service';
import { ScoreFilterService } from 'src/app/services/score-filter.service';
import { ToastService } from 'src/app/services/toast.service';
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';
import { TeamNamePipe } from 'src/app/pipes/team-name.pipe';

@Component({
  selector: 'app-individual-scores',
  templateUrl: './individual-scores.page.html',
  styleUrls: ['./individual-scores.page.scss'],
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
    IonSelect,
    IonSelectOption,
    IonList,
    IonItem,
    IonChip,
    IonAccordion,
    IonAccordionGroup,
    IonSkeletonText,
  ],
})
export class IndividualScoresPage {
  private readonly eventService = inject(EventService);
  private readonly apiScore = inject(apiScoreService);
  private readonly helperFunctions = inject(HelperFunctionsService);
  private readonly toastService = inject(ToastService);
  private readonly authService = inject(AuthService);
  private readonly config = inject(AppConfigService);
  readonly scoreFilter = inject(ScoreFilterService);

  readonly year = input.required<number, string | number>({
    transform: numberAttribute,
  });
  readonly ordinal = input.required<number, string | number>({
    transform: numberAttribute,
  });

  readonly expandedAccordions = signal<string[]>([]);
  private readonly defaultTeamApplied = signal(false);

  readonly userCrossfitId = computed(
    () => this.authService.userCustomClaims()?.crossfit_id,
  );

  readonly ageCategories = computed(() =>
    this.scoreFilter.getAgeCategories(this.year()),
  );

  private readonly event = computed(() => {
    if (this.ordinal() === 0) {
      return `${this.year()} Total`;
    }
    return this.eventService.eventMap().get(`${this.year()}-${this.ordinal()}`);
  });

  readonly eventLabel = computed(() => this.event() ?? 'Event');

  readonly filterSubtitle = computed(() => {
    const filter = this.scoreFilter.filter();
    const team = filter.team.replace(/^\s*\d+\.?\s*/, '');
    return `${team} · ${filter.gender} · ${filter.ageCategory}`;
  });

  private readonly scores = rxResource({
    params: () => ({
      year: this.year(),
      ordinal: this.ordinal(),
      affiliateId: this.config.affiliateId,
    }),
    stream: ({ params }) =>
      this.apiScore.getIndividualScoresScoreIndividualGet({
        affiliate_id: params.affiliateId,
        year: params.year,
        ordinal: params.ordinal > 0 ? params.ordinal : null,
      }),
  });

  readonly dataLoaded = computed(
    () =>
      this.scores.status() === 'resolved' || this.scores.status() === 'error',
  );

  private readonly allScores = computed(
    () => this.scores.value() ?? ([] as apiIndividualScoreModel[]),
  );

  readonly teamsList = computed(() => [
    'All',
    ...this.allScores()
      .map((value) => value.team_name)
      .filter(this.helperFunctions.filterUnique)
      .sort(),
  ]);

  private readonly filteredScores = computed(() => {
    const filter = this.scoreFilter.filter();
    return this.allScores()
      .filter(
        (value) =>
          value.gender === filter.gender &&
          value.age_category === filter.ageCategory &&
          (filter.team === 'All' || value.team_name === filter.team),
      )
      .sort((a, b) => {
        if (a.total_individual_score === b.total_individual_score) {
          return a.name.localeCompare(b.name);
        }
        return b.total_individual_score - a.total_individual_score;
      });
  });

  readonly aggregatedScores = computed(() => {
    const scoreMap = new Map<number, apiIndividualScoreModel>();

    for (const score of this.filteredScores()) {
      const existing = scoreMap.get(score.crossfit_id);
      if (!existing) {
        scoreMap.set(score.crossfit_id, { ...score });
        continue;
      }
      existing.participation_score += score.participation_score;
      existing.top3_score += score.top3_score;
      existing.judge_score += score.judge_score;
      existing.attendance_score += score.attendance_score;
      existing.appreciation_score += score.appreciation_score;
      existing.rookie_score += score.rookie_score;
      existing.total_individual_score += score.total_individual_score;
    }

    return Array.from(scoreMap.values()).sort((a, b) => {
      if (a.total_individual_score === b.total_individual_score) {
        return a.name.localeCompare(b.name);
      }
      return b.total_individual_score - a.total_individual_score;
    });
  });

  readonly podiumAthletes = computed(() =>
    this.aggregatedScores().slice(0, 3),
  );

  readonly hasResults = computed(() => this.aggregatedScores().length > 0);

  constructor() {
    addIcons({ trophyOutline });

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
      const data = this.scores.value();
      if (!data || this.defaultTeamApplied()) {
        return;
      }
      const userTeam = data.find(
        (row) => row.crossfit_id === this.userCrossfitId(),
      )?.team_name;
      const teams = [
        'All',
        ...data
          .map((row) => row.team_name)
          .filter(this.helperFunctions.filterUnique),
      ];
      if (userTeam && teams.includes(userTeam)) {
        this.scoreFilter.setFilter({ team: userTeam });
      } else {
        this.scoreFilter.setFilter({ team: 'All' });
      }
      this.defaultTeamApplied.set(true);
    });

    effect(() => {
      const err = this.scores.error();
      if (!err) {
        return;
      }
      console.error(err);
      this.toastService.showError(
        'Error fetching individual scores: ' +
          (apiErrorDetail(err) ||
            apiErrorStatusText(err, 'Check backend is running.')),
      );
    });
  }

  handleRefresh(event: CustomEvent) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
    this.expandedAccordions.set([]);
    this.defaultTeamApplied.set(false);
    this.scores.reload();
    (event.target as HTMLIonRefresherElement).complete();
  }

  onSelectionChanged(
    event: CustomEvent,
    type: 'gender' | 'ageCategory' | 'team',
  ) {
    if (type === 'gender') {
      this.scoreFilter.setFilter({ gender: event.detail.value });
    } else if (type === 'ageCategory') {
      this.scoreFilter.setFilter({ ageCategory: event.detail.value });
    } else if (type === 'team') {
      this.scoreFilter.setFilter({ team: event.detail.value });
    }
    this.expandedAccordions.set([]);
  }

  categoryLabel(category: string): string {
    return category.replace('Masters ', '');
  }

  isCurrentUser(crossfitId: number): boolean {
    return crossfitId === this.userCrossfitId();
  }

  breakdown(
    score: apiIndividualScoreModel,
  ): { label: string; value: number }[] {
    return [
      { label: 'Participation', value: score.participation_score },
      { label: 'Top 3', value: score.top3_score },
      { label: 'Judge', value: score.judge_score },
      { label: 'Attendance', value: score.attendance_score },
      { label: 'Appreciation', value: score.appreciation_score },
      { label: 'Rookie of the Year', value: score.rookie_score },
    ].filter((row) => row.value);
  }
}
