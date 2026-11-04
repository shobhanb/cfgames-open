import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  signal,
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
  IonSkeletonText,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { peopleOutline, trophyOutline } from 'ionicons/icons';
import { apiTeamScoreModel } from 'src/app/api/models';
import { apiScoreService } from 'src/app/api/services';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { AuthService } from 'src/app/services/auth.service';
import { EventService } from 'src/app/services/event.service';
import { ToastService } from 'src/app/services/toast.service';
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';
import { TeamNamePipe } from 'src/app/pipes/team-name.pipe';

type RankedTeamScore = apiTeamScoreModel & { rank: number };

@Component({
  selector: 'app-team-scores',
  templateUrl: './team-scores.page.html',
  styleUrls: ['./team-scores.page.scss'],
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
    IonList,
    IonItem,
    IonLabel,
    IonChip,
    IonAccordion,
    IonAccordionGroup,
    IonSkeletonText,
  ],
})
export class TeamScoresPage {
  private readonly eventService = inject(EventService);
  private readonly apiScore = inject(apiScoreService);
  private readonly toastService = inject(ToastService);
  private readonly config = inject(AppConfigService);
  readonly authService = inject(AuthService);

  readonly year = input.required<number, string | number>({
    transform: numberAttribute,
  });
  readonly ordinal = input.required<number, string | number>({
    transform: numberAttribute,
  });

  readonly expandedAccordions = signal<string[]>([]);

  private readonly event = computed(() => {
    if (this.ordinal() === 0) {
      return `${this.year()} Total`;
    }
    return this.eventService.eventMap().get(`${this.year()}-${this.ordinal()}`);
  });

  readonly eventLabel = computed(() => this.event() ?? 'Event');

  private readonly scores = rxResource({
    params: () => ({
      year: this.year(),
      ordinal: this.ordinal(),
      affiliateId: this.config.affiliateId,
    }),
    stream: ({ params }) =>
      this.apiScore.getTeamScoresScoreTeamGet({
        affiliate_id: params.affiliateId,
        year: params.year,
        ordinal: params.ordinal > 0 ? params.ordinal : null,
      }),
  });

  readonly dataLoaded = computed(
    () =>
      this.scores.status() === 'resolved' || this.scores.status() === 'error',
  );

  private readonly teamScores = computed(
    () => this.scores.value() ?? ([] as apiTeamScoreModel[]),
  );

  private readonly aggregatedScores = computed(() => {
    const scoreMap = new Map<string, apiTeamScoreModel>();

    for (const score of this.teamScores()) {
      const existing = scoreMap.get(score.team_name);
      if (!existing) {
        scoreMap.set(score.team_name, { ...score });
        continue;
      }
      existing.participation_score += score.participation_score;
      existing.top3_score += score.top3_score;
      existing.judge_score += score.judge_score;
      existing.attendance_score += score.attendance_score;
      existing.appreciation_score += score.appreciation_score;
      existing.rookie_score += score.rookie_score;
      existing.side_challenge_score += score.side_challenge_score;
      existing.spirit_score += score.spirit_score;
      existing.social_media_score += score.social_media_score;
      existing.total_team_score += score.total_team_score;
    }

    return Array.from(scoreMap.values())
      .filter((score) => score.total_team_score > 0)
      .sort((a, b) => {
        if (a.total_team_score === b.total_team_score) {
          return a.team_name.localeCompare(b.team_name);
        }
        return b.total_team_score - a.total_team_score;
      });
  });

  readonly rankedScores = computed<RankedTeamScore[]>(() => {
    const scores = this.aggregatedScores();
    let lastScore: number | null = null;
    let lastRank = 0;
    return scores.map((score, idx) => {
      const rank =
        score.total_team_score !== lastScore ? idx + 1 : lastRank;
      lastScore = score.total_team_score;
      lastRank = rank;
      return { ...score, rank };
    });
  });

  readonly podiumTeams = computed(() =>
    this.rankedScores()
      .filter((t) => t.rank <= 3)
      .slice(0, 3),
  );

  readonly hasResults = computed(() => this.rankedScores().length > 0);

  constructor() {
    addIcons({ peopleOutline, trophyOutline });

    effect(() => {
      const err = this.scores.error();
      if (!err) {
        return;
      }
      console.error(err);
      this.toastService.showError(
        'Error loading team scores: ' +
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
    this.scores.reload();
    (event.target as HTMLIonRefresherElement).complete();
  }

  isCurrentTeam(teamName: string): boolean {
    return teamName === this.authService.athlete()?.team_name;
  }

  breakdown(score: apiTeamScoreModel): { label: string; value: number }[] {
    return [
      { label: 'Participation', value: score.participation_score },
      { label: 'Top 3', value: score.top3_score },
      { label: 'Judge', value: score.judge_score },
      { label: 'Attendance', value: score.attendance_score },
      { label: 'Appreciation', value: score.appreciation_score },
      { label: 'Rookie of the Year', value: score.rookie_score },
      { label: 'Side Challenge', value: score.side_challenge_score },
      { label: 'Spirit', value: score.spirit_score },
      { label: 'Social Media', value: score.social_media_score },
    ].filter((row) => row.value);
  }
}
