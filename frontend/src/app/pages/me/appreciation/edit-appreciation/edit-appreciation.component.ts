import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  IonButton,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
  IonTextarea,
} from '@ionic/angular';
import { from, switchMap } from 'rxjs';
import { apiAppreciationModel, apiAthleteDetail } from 'src/app/api/models';
import { apiAppreciationService } from 'src/app/api/services';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { AthleteDataService } from 'src/app/services/athlete-data.service';
import { AthleteNameModalService } from 'src/app/services/athlete-name-modal.service';
import { AuthService } from 'src/app/services/auth.service';
import { EventService } from 'src/app/services/event.service';
import { ToastService } from 'src/app/services/toast.service';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';

@Component({
  selector: 'app-edit-appreciation',
  templateUrl: './edit-appreciation.component.html',
  styleUrls: ['./edit-appreciation.component.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    PageToolbarComponent,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonTextarea,
    IonButton,
    IonSkeletonText,
  ],
})
export class EditAppreciationComponent {
  private readonly authService = inject(AuthService);
  private readonly apiAppreciationService = inject(apiAppreciationService);
  private readonly toastService = inject(ToastService);
  private readonly athleteNameModalService = inject(AthleteNameModalService);
  private readonly athleteDataService = inject(AthleteDataService);
  private readonly router = inject(Router);
  private readonly config = inject(AppConfigService);
  readonly eventService = inject(EventService);

  readonly year = input.required<number, string | number>({
    transform: numberAttribute,
  });
  readonly ordinal = input.required<number, string | number>({
    transform: numberAttribute,
  });

  readonly appreciationForm = new FormGroup({
    teamVoteText: new FormControl<string | null>(null),
    nonTeamVoteText: new FormControl<string | null>(null),
  });

  private readonly reloadTick = signal(0);

  private readonly data = rxResource({
    params: () => ({
      year: this.year(),
      ordinal: this.ordinal(),
      tick: this.reloadTick(),
    }),
    stream: ({ params }) =>
      from(this.athleteDataService.getData().catch(() => undefined)).pipe(
        switchMap(() =>
          this.apiAppreciationService.getMyAppreciationAppreciationGet({
            year: params.year,
            ordinal: params.ordinal,
          }),
        ),
      ),
  });

  readonly dataLoaded = computed(
    () =>
      this.data.status() === 'resolved' || this.data.status() === 'error',
  );

  readonly appreciation = computed<apiAppreciationModel | null>(
    () => this.data.value()?.[0] ?? null,
  );

  readonly eventLabel = computed(
    () =>
      this.eventService.getWeekendEventName(this.ordinal(), this.year()) ??
      `${this.year()}.${this.ordinal()}`,
  );

  readonly selectedTeamVoteName = linkedSignal<string | null>(() =>
    this.athleteDataService.getAthleteName(
      this.appreciation()?.team_vote_crossfit_id ?? 0,
    ),
  );

  readonly selectedTeamVoteCrossfitId = linkedSignal<number | null>(() =>
    this.athleteDataService.getCrossfitId(this.selectedTeamVoteName() ?? ''),
  );

  readonly selectedNonTeamVoteName = linkedSignal<string | null>(() =>
    this.athleteDataService.getAthleteName(
      this.appreciation()?.non_team_vote_crossfit_id ?? 0,
    ),
  );

  readonly selectedNonTeamVoteCrossfitId = linkedSignal<number | null>(() =>
    this.athleteDataService.getCrossfitId(
      this.selectedNonTeamVoteName() ?? '',
    ),
  );

  readonly teamAthleteNames = computed(() =>
    this.athleteDataService
      .athleteData()
      .filter(
        (a: apiAthleteDetail) =>
          a.team_name === this.authService.athlete()?.team_name,
      )
      .map((a) => a.name),
  );

  readonly nonTeamAthleteNames = computed(() =>
    this.athleteDataService
      .athleteData()
      .filter(
        (a: apiAthleteDetail) =>
          a.team_name !== this.authService.athlete()?.team_name,
      )
      .map((a) => a.name),
  );

  readonly formValid = computed(() => {
    const teamId = this.selectedTeamVoteCrossfitId();
    const nonTeamId = this.selectedNonTeamVoteCrossfitId();
    const teamName = this.selectedTeamVoteName();
    const nonTeamName = this.selectedNonTeamVoteName();
    return (
      !!teamName &&
      !!nonTeamName &&
      teamId != null &&
      teamId !== 0 &&
      nonTeamId != null &&
      nonTeamId !== 0
    );
  });

  constructor() {
    effect(() => {
      const appreciation = this.appreciation();
      if (!this.dataLoaded()) {
        return;
      }
      this.appreciationForm.patchValue({
        teamVoteText: appreciation?.team_vote_text ?? null,
        nonTeamVoteText: appreciation?.non_team_vote_text ?? null,
      });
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

  handleRefresh(event: CustomEvent) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
    this.reloadTick.update((n) => n + 1);
    (event.target as HTMLIonRefresherElement).complete();
  }

  async onClickTeamVoteName() {
    const selectedAthlete =
      await this.athleteNameModalService.openAthleteSelectModal(
        this.teamAthleteNames,
      );
    if (selectedAthlete) {
      this.selectedTeamVoteName.set(selectedAthlete);
    }
  }

  async onClickNonTeamVoteName() {
    const selectedAthlete =
      await this.athleteNameModalService.openAthleteSelectModal(
        this.nonTeamAthleteNames,
      );
    if (selectedAthlete) {
      this.selectedNonTeamVoteName.set(selectedAthlete);
    }
  }

  onClickSubmit() {
    if (!this.formValid()) {
      this.toastService.showWarning(
        'Please select both team and non-team athletes',
      );
      return;
    }

    const crossfitId = this.authService.athlete()?.crossfit_id;
    if (!crossfitId) {
      this.toastService.showError('Athlete profile not loaded');
      return;
    }

    this.apiAppreciationService
      .updateMyAppreciationAppreciationPost({
        body: {
          affiliate_id: this.config.affiliateId,
          year: this.year(),
          ordinal: this.ordinal(),
          crossfit_id: crossfitId,
          team_vote_crossfit_id: this.selectedTeamVoteCrossfitId()!,
          team_vote_text: this.appreciationForm.value.teamVoteText ?? null,
          non_team_vote_crossfit_id: this.selectedNonTeamVoteCrossfitId()!,
          non_team_vote_text:
            this.appreciationForm.value.nonTeamVoteText ?? null,
        },
      })
      .subscribe({
        next: () => {
          this.toastService.showSuccess(
            'Appreciation form submitted successfully',
          );
          void this.router.navigate(['/me/appreciation']);
        },
        error: (error) => {
          console.error(error);
          this.toastService.showError(
            'Failed to submit appreciation form: ' +
              (apiErrorDetail(error) ||
                apiErrorStatusText(error, 'Please try again.')),
          );
        },
      });
  }
}
