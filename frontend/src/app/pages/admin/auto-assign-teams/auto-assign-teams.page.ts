import {
  Component,
  computed,
  inject,
  linkedSignal,
  OnInit,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonList,
  IonItem,
  IonSelect,
  IonSelectOption,
  IonLabel,
  IonNote,
  IonButton,
  IonCard,
  IonCardTitle,
  IonCardHeader,
  IonCardContent,
  IonText,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonInput,
} from '@ionic/angular';
import { ToolbarButtonsComponent } from 'src/app/shared/toolbar-buttons/toolbar-buttons.component';
import { ToastService } from 'src/app/services/toast.service';
import { AlertService } from 'src/app/services/alert.service';
import { apiFailureMessage } from 'src/app/services/api-call.util';
import { apiAthleteService } from 'src/app/api/services';
import { AthleteDataService } from 'src/app/services/athlete-data.service';
import { AppConfigService } from 'src/app/services/app-config.service';
import { apiAutoTeamAssignmentOutput } from 'src/app/api/models';
import {
  cleanTeamName,
  countByTeam,
  isLeftOutOfScoring,
  newTeamNameProblem,
} from './new-team-names';

@Component({
  selector: 'app-auto-assign-teams',
  templateUrl: './auto-assign-teams.page.html',
  styleUrls: ['./auto-assign-teams.page.scss'],
  standalone: true,
  imports: [
    IonRefresherContent,
    IonRefresher,
    IonModal,
    IonText,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonCard,
    IonButton,
    IonNote,
    IonLabel,
    IonItem,
    IonList,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonInput,
    CommonModule,
    FormsModule,
    ToolbarButtonsComponent,
    IonSelect,
    IonSelectOption,
  ],
})
export class AutoAssignTeamsPage implements OnInit {
  private apiAthlete = inject(apiAthleteService);
  private toastService = inject(ToastService);
  private alertService = inject(AlertService);
  private config = inject(AppConfigService);
  athleteDataService = inject(AthleteDataService);

  dataLoaded = signal<boolean>(false);

  selectedFromTeam = signal<string | null>(null);
  selectedToTeams = signal<string[]>([]);
  newTeams = signal<string[]>([]);
  newTeamDraft = signal('');
  nameProblem = signal<string | null>(null);
  assigning = signal(false);
  targets = computed(() => [...this.selectedToTeams(), ...this.newTeams()]);

  openResultsModal = linkedSignal<boolean>(
    () => this.teamAssignmentResults().length > 0
  );
  teamAssignmentResults = signal<apiAutoTeamAssignmentOutput[]>([]);
  resultTargets = signal<string[]>([]);
  resultNewTeams = signal<string[]>([]);
  leftoverInSource = signal(0);
  assignmentTotals = computed(() =>
    countByTeam(this.teamAssignmentResults(), this.resultTargets())
  );

  fromTeamsList = this.athleteDataService.teamNames;
  toTeamsList = computed(() =>
    this.athleteDataService
      .teamNames()
      .filter((value) => value !== this.selectedFromTeam())
  );

  readonly isLeftOutOfScoring = isLeftOutOfScoring;

  constructor() {}

  handleRefresh(event: CustomEvent) {
    this.getData();
    (event.target as HTMLIonRefresherElement).complete();
  }

  ngOnInit() {
    this.getData();
  }

  async getData() {
    this.dataLoaded.set(false);
    await this.athleteDataService
      .getData()
      .then(() => this.dataLoaded.set(true));
  }

  handleFromTeamChange(event: CustomEvent) {
    this.selectedFromTeam.set(event.detail.value);
    this.selectedToTeams.set([]);
  }

  handleToTeamChange(event: CustomEvent) {
    this.selectedToTeams.set(event.detail.value ?? []);
  }

  onNewTeamDraft(event: CustomEvent) {
    this.newTeamDraft.set((event.detail.value as string | null) ?? '');
    this.nameProblem.set(null);
  }

  addNewTeam() {
    const source = this.selectedFromTeam();
    if (!source) {
      this.toastService.showToast(
        'Please select a team to assign from and at least one team to assign to.',
        'warning'
      );
      return;
    }

    const draft = this.newTeamDraft();
    const existing = this.fromTeamsList();
    const problem = newTeamNameProblem(
      draft,
      existing,
      this.newTeams(),
      source
    );
    if (problem) {
      this.nameProblem.set(problem);
      return;
    }

    const name = existing.includes(draft) ? draft : cleanTeamName(draft);
    if (this.targets().includes(name)) {
      this.newTeamDraft.set('');
      this.nameProblem.set(null);
      return;
    }

    if (existing.includes(name)) {
      this.selectedToTeams.update((teams) => [...teams, name]);
    } else {
      this.newTeams.update((teams) => [...teams, name]);
    }
    this.newTeamDraft.set('');
    this.nameProblem.set(null);
  }

  removeNewTeam(name: string) {
    this.newTeams.update((teams) => teams.filter((team) => team !== name));
  }

  athletesInSource(): number {
    const source = this.selectedFromTeam();
    if (!source) {
      return 0;
    }
    return this.athleteDataService
      .athleteData()
      .filter((athlete) => athlete.team_name === source).length;
  }

  async handleAutoAssign() {
    if (this.assigning()) {
      return;
    }
    if (!this.selectedFromTeam() || this.targets().length === 0) {
      this.toastService.showToast(
        'Please select a team to assign from and at least one team to assign to.',
        'warning'
      );
      return;
    }

    this.assigning.set(true);
    const source = this.selectedFromTeam()!;
    const chosen = this.targets();
    const added = [...this.newTeams()];
    const athleteCount = this.athletesInSource();
    const teamWord = chosen.length === 1 ? 'team' : 'teams';
    const athleteWord = athleteCount === 1 ? 'athlete' : 'athletes';
    const confirmed = await this.alertService.showConfirm(
      'Auto Assign Teams',
      `Assign ${athleteCount} ${athleteWord} from ${source} to ${chosen.length} ${teamWord}?`
    );
    if (!confirmed) {
      this.assigning.set(false);
      return;
    }

    this.apiAthlete
      .randomAssignAthletesAthleteTeamRandomAssignPost({
        body: {
          affiliate_id: this.config.affiliateId,
          year: this.config.year,
          assign_from_team_name: source,
          assign_to_team_names: chosen,
        },
      })
      .subscribe({
        next: (data: apiAutoTeamAssignmentOutput[]) => {
          void this.finishAssignment(data, source, chosen, added);
        },
        error: (error) => {
          console.error('Error during auto assignment:', error);
          this.toastService.showToast(
            apiFailureMessage('Failed to auto-assign athletes', error),
            'danger'
          );
          this.assigning.set(false);
        },
      });
  }

  onDismissResultsModal() {
    this.openResultsModal.set(false);
    this.teamAssignmentResults.set([]);
    this.resultTargets.set([]);
    this.resultNewTeams.set([]);
    this.leftoverInSource.set(0);
  }

  private async finishAssignment(
    data: apiAutoTeamAssignmentOutput[],
    source: string,
    chosen: string[],
    added: string[]
  ) {
    try {
      await this.getData();
      const leftover = this.athleteDataService
        .athleteData()
        .filter((athlete) => athlete.team_name === source).length;
      this.leftoverInSource.set(leftover);

      if (data.length === 0) {
        this.toastService.showToast('No athletes were assigned.', 'warning');
        return;
      }

      this.toastService.showToast('Successfully assigned athletes');
      this.resultTargets.set(chosen);
      this.resultNewTeams.set(added);
      this.teamAssignmentResults.set(data);
      this.selectedToTeams.set([]);
      this.newTeams.set([]);
    } finally {
      this.assigning.set(false);
    }
  }
}
