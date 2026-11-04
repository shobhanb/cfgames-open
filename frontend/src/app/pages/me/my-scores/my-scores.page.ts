import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  IonButton,
  IonChip,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { openOutline, trophyOutline } from 'ionicons/icons';
import { apiUserScoreModel } from 'src/app/api/models';
import { apiScoreService } from 'src/app/api/services';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AuthService } from 'src/app/services/auth.service';
import { EventService } from 'src/app/services/event.service';
import { ToastService } from 'src/app/services/toast.service';
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';
import { TeamNamePipe } from 'src/app/pipes/team-name.pipe';

@Component({
  selector: 'app-my-scores',
  templateUrl: './my-scores.page.html',
  styleUrls: ['./my-scores.page.scss'],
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
    IonNote,
    IonButton,
    IonIcon,
    IonChip,
    IonSkeletonText,
  ],
})
export class MyScoresPage {
  private readonly toastService = inject(ToastService);
  private readonly apiScore = inject(apiScoreService);
  readonly authService = inject(AuthService);
  readonly eventService = inject(EventService);

  readonly pageTitle = computed(() => {
    const name = this.authService.user()?.displayName;
    return name ? `${name}'s Scores` : 'My Scores';
  });

  private readonly scores = rxResource({
    stream: () => this.apiScore.getMyScoresScoreMeGet(),
  });

  readonly dataLoaded = computed(
    () =>
      this.scores.status() === 'resolved' || this.scores.status() === 'error',
  );

  readonly groupedScores = computed(() => {
    const groups = new Map<number, apiUserScoreModel[]>();
    for (const score of this.scores.value() ?? []) {
      const list = groups.get(score.year) ?? [];
      list.push(score);
      groups.set(score.year, list);
    }
    return Array.from(groups.entries())
      .map(([year, yearScores]) => ({
        year,
        teamName: yearScores[0]?.team_name ?? '',
        scores: [...yearScores].sort((a, b) => a.ordinal - b.ordinal),
      }))
      .sort((a, b) => b.year - a.year);
  });

  readonly hasResults = computed(() => this.groupedScores().length > 0);

  constructor() {
    addIcons({ openOutline, trophyOutline });

    effect(() => {
      const err = this.scores.error();
      if (!err) {
        return;
      }
      console.error(err);
      this.toastService.showError(
        'Error loading scores: ' +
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

  eventLabel(score: apiUserScoreModel): string {
    return (
      this.eventService.getEventName(score.ordinal, score.year) ??
      `${score.year}.${score.ordinal}`
    );
  }

  standardsHref(score: apiUserScoreModel): string {
    return `${this.eventService.baseURL}/${score.year}/${score.ordinal}`;
  }
}
