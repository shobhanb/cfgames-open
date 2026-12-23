import { computed, inject, Injectable } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Observable } from 'rxjs';
import { apiHeatAssignmentModel, apiHeatsModel } from 'src/app/api/models';
import {
  apiHeatAssignmentsService,
  apiHeatsService,
} from 'src/app/api/services';
import { apiFailureMessage } from 'src/app/services/api-call.util';
import { AthleteDataService } from 'src/app/services/athlete-data.service';
import { AthleteNameModalService } from 'src/app/services/athlete-name-modal.service';
import { toDateTimeInputValue } from 'src/app/services/date-time.util';
import { JudgeDataService } from 'src/app/services/judge-data.service';
import { ToastService } from 'src/app/services/toast.service';
import { ManageHeatsStore } from './manage-heats.store';

const NONE = 'None';
const NON_GYM_ATHLETE = 'Add Non-Gym Athlete';

/** Manual edits to one heat: who competes, who judges, and when it starts. */
@Injectable()
export class AssignmentEditorService {
  private readonly store = inject(ManageHeatsStore);
  private readonly apiHeats = inject(apiHeatsService);
  private readonly apiHeatAssignments = inject(apiHeatAssignmentsService);
  private readonly athleteData = inject(AthleteDataService);
  private readonly judgeData = inject(JudgeDataService);
  private readonly names = inject(AthleteNameModalService);
  private readonly toast = inject(ToastService);
  private readonly alerts = inject(AlertController);

  async addAthlete(heat: apiHeatsModel): Promise<void> {
    if (this.refuseIfLocked(heat)) return;

    const name = await this.pickAthlete();
    if (!name || name === NONE) return;
    await this.enterAthlete(name, heat, null);
  }

  async changeAthlete(
    assignment: apiHeatAssignmentModel,
    heat: apiHeatsModel,
  ): Promise<void> {
    if (this.refuseIfLocked(heat)) return;

    const name = await this.pickAthlete(assignment.id);
    if (!name) return;
    if (name === NONE) {
      this.save(
        this.apiHeatAssignments.clearAthleteHeatAssignmentsAssignmentIdClearAthletePatch(
          { assignment_id: assignment.id },
        ),
        'Athlete removed',
        'Failed to remove athlete',
      );
      return;
    }
    await this.enterAthlete(name, heat, assignment.id);
  }

  async changeJudge(
    assignment: apiHeatAssignmentModel,
    heat: apiHeatsModel,
  ): Promise<void> {
    if (this.refuseIfLocked(heat)) return;

    const name = await this.pickJudge(assignment, heat);
    if (!name) return;
    if (name === NONE) {
      this.save(
        this.apiHeatAssignments.clearJudgeHeatAssignmentsAssignmentIdClearJudgePatch(
          { assignment_id: assignment.id },
        ),
        'Judge removed',
        'Failed to remove judge',
      );
      return;
    }

    const judge = this.judgeData.judges().find((j) => j.name === name);
    if (!judge) {
      this.toast.showToast('Judge not found', 'danger');
      return;
    }
    this.save(
      this.apiHeatAssignments.updateExistingHeatAssignmentHeatAssignmentsAssignmentIdPatch(
        {
          assignment_id: assignment.id,
          body: { judge_crossfit_id: judge.crossfit_id, judge_name: name },
        },
      ),
      'Judge updated successfully',
      'Failed to update judge',
    );
  }

  removeAssignment(assignment: apiHeatAssignmentModel): void {
    if (assignment.is_locked) {
      this.showLockedWarning();
      return;
    }
    this.save(
      this.apiHeatAssignments.deleteExistingHeatAssignmentHeatAssignmentsAssignmentIdDelete(
        { assignment_id: assignment.id },
      ),
      'Assignment removed',
      'Failed to remove assignment',
    );
  }

  async changeHeatTime(heat: apiHeatsModel): Promise<void> {
    if (this.refuseIfLocked(heat)) return;

    const alert = await this.alerts.create({
      header: 'Edit Heat Time',
      inputs: [
        {
          name: 'startTime',
          type: 'datetime-local',
          value: toDateTimeInputValue(heat.start_time),
          label: 'Start Time',
        },
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Update',
          handler: ({ startTime }) => this.saveHeatTime(heat, startTime),
        },
      ],
    });
    await alert.present();
  }

  private refuseIfLocked(heat: apiHeatsModel): boolean {
    const locked = this.store.isLocked(heat);
    if (locked) this.showLockedWarning();
    return locked;
  }

  private showLockedWarning(): void {
    this.toast.showToast('Cannot edit locked heat', 'warning');
  }

  /** Offer everyone who is not in another assignment of this event. */
  private pickAthlete(forAssignmentId?: string): Promise<string | undefined> {
    const taken = new Set(
      this.store
        .eventAssignments()
        .filter((a) => a.id !== forAssignmentId)
        .map((a) => a.athlete_crossfit_id),
    );
    // A signal, so the list fills in if the picker opens before the athletes have loaded.
    const options = computed(() => [
      NONE,
      NON_GYM_ATHLETE,
      ...this.athleteData
        .athleteData()
        .filter((athlete) => !taken.has(athlete.crossfit_id))
        .map((athlete) => athlete.name),
    ]);
    return this.names.openAthleteSelectModal(options);
  }

  /** Offer everyone who is not already judging in this heat. */
  private pickJudge(
    assignment: apiHeatAssignmentModel,
    heat: apiHeatsModel,
  ): Promise<string | undefined> {
    // Not just the rows on screen: a search can hide judges who are in the heat.
    const judging = new Set(
      this.store
        .eventAssignments()
        .filter((a) => a.heat_id === heat.id && a.id !== assignment.id)
        .map((a) => a.judge_crossfit_id),
    );
    const options = computed(() => [
      NONE,
      ...this.judgeData
        .judges()
        .filter((judge) => !judging.has(judge.crossfit_id))
        .map((judge) => judge.name),
    ]);
    return this.names.openAthleteSelectModal(options);
  }

  /** Save the picked athlete, asking for details first if they are not from this gym. */
  private async enterAthlete(
    name: string,
    heat: apiHeatsModel,
    assignmentId: string | null,
  ): Promise<void> {
    if (name === NON_GYM_ATHLETE) {
      await this.askForNonGymAthlete(heat, assignmentId);
      return;
    }
    const crossfitId = this.athleteData.getCrossfitId(name);
    if (!crossfitId) {
      this.toast.showToast('Athlete not found', 'danger');
      return;
    }
    this.saveAthlete(crossfitId, name, heat, assignmentId);
  }

  private async askForNonGymAthlete(
    heat: apiHeatsModel,
    assignmentId: string | null,
  ): Promise<void> {
    const alert = await this.alerts.create({
      header: NON_GYM_ATHLETE,
      inputs: [
        { name: 'name', type: 'text', placeholder: 'Athlete Name' },
        { name: 'crossfit_id', type: 'number', placeholder: 'CrossFit ID' },
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Add',
          handler: (data) => {
            if (!data.name || !data.crossfit_id) {
              this.toast.showToast('Please fill all fields', 'warning');
              return false;
            }
            this.saveAthlete(
              parseInt(data.crossfit_id, 10),
              data.name,
              heat,
              assignmentId,
            );
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  /** Put an athlete in an existing row, or in a new one when there is no assignment ID. */
  private saveAthlete(
    crossfitId: number,
    name: string,
    heat: apiHeatsModel,
    assignmentId: string | null,
  ): void {
    const athlete = { athlete_crossfit_id: crossfitId, athlete_name: name };
    if (assignmentId) {
      this.save(
        this.apiHeatAssignments.updateExistingHeatAssignmentHeatAssignmentsAssignmentIdPatch(
          { assignment_id: assignmentId, body: athlete },
        ),
        `${name} assigned to heat`,
        'Error assigning athlete',
      );
    } else {
      this.save(
        this.apiHeatAssignments.createNewHeatAssignmentHeatAssignmentsPost({
          body: { heat_id: heat.id, ...athlete },
        }),
        `${name} added successfully`,
        'Failed to add athlete',
      );
    }
  }

  private saveHeatTime(heat: apiHeatsModel, startTime: string): void {
    this.save(
      this.apiHeats.updateExistingHeatHeatsYearAffiliateIdOrdinalStartTimePatch(
        {
          year: heat.year,
          affiliate_id: heat.affiliate_id,
          ordinal: heat.ordinal,
          start_time: heat.start_time,
          body: { start_time: startTime, max_athletes: heat.max_athletes },
        },
      ),
      'Heat time updated',
      'Error updating heat',
      () => this.store.reload(),
    );
  }

  private save(
    request: Observable<unknown>,
    success: string,
    failure: string,
    reload: () => void = () => this.store.refreshAssignments(),
  ): void {
    request.subscribe({
      next: () => {
        this.toast.showToast(success, 'success');
        reload();
      },
      error: (error) => {
        console.error(failure, error);
        this.toast.showToast(apiFailureMessage(failure, error), 'danger');
      },
    });
  }
}
