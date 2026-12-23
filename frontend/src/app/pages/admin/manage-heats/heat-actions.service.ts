import { inject, Injectable } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { forkJoin, Observable } from 'rxjs';
import {
  apiAssignAthletesResponse,
  apiAssignJudgesResponse,
  apiHeatAssignmentModel,
  apiHeatsModel,
  apiToggleResponse,
} from 'src/app/api/models';
import {
  apiHeatAssignmentsService,
  apiHeatsService,
} from 'src/app/api/services';
import { apiFailureMessage } from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { ToastService } from 'src/app/services/toast.service';
import { ManageHeatsStore } from './manage-heats.store';

type HeatFlag = 'locked' | 'published';

const FLAG_TEXT = {
  locked: { verb: 'lock', on: 'locked', off: 'unlocked' },
  published: { verb: 'publish', on: 'published', off: 'unpublished' },
};

/** Actions on whole heats: automatic assignment, bulk delete, locking and publishing. */
@Injectable()
export class HeatActionsService {
  private readonly store = inject(ManageHeatsStore);
  private readonly apiHeats = inject(apiHeatsService);
  private readonly apiHeatAssignments = inject(apiHeatAssignmentsService);
  private readonly config = inject(AppConfigService);
  private readonly toast = inject(ToastService);
  private readonly alerts = inject(AlertController);

  assignAthletes(): void {
    const body = this.selectedEvent();
    if (!body) return;
    this.runAssignment(
      this.apiHeatAssignments.assignAthletesHeatAssignmentsAssignAthletesPost({
        body,
      }),
      'Failed to assign athletes',
    );
  }

  assignJudges(): void {
    const body = this.selectedEvent();
    if (!body) return;
    this.runAssignment(
      this.apiHeatAssignments.assignJudgesHeatAssignmentsAssignJudgesPost({
        body,
      }),
      'Failed to assign judges',
    );
  }

  deleteUnlocked(): void {
    const body = this.selectedEvent();
    if (!body) return;
    const confirmed = confirm(
      'Are you sure you want to delete all assignments for this event? This action cannot be undone.',
    );
    if (!confirmed) return;

    this.store.busy.set(true);
    this.apiHeatAssignments
      .deleteUnlockedAssignmentsHeatAssignmentsDeleteUnlockedPost({ body })
      .subscribe({
        next: (result) => {
          this.toast.showToast(
            `Successfully deleted ${result.deleted_count} assignments from ${result.heats_found} heats`,
            'success',
          );
          this.reloadAfterAction();
        },
        error: (error) => {
          this.showFailure('Failed to delete assignments', error);
          this.store.busy.set(false);
        },
      });
  }

  /** Lock or publish one heat, or undo it, based on the first row shown for the heat. */
  toggleHeat(flag: HeatFlag, heat: apiHeatsModel): void {
    const [first] = this.store.assignmentsShownFor(heat);
    if (!first) return;

    const value = !this.isSet(flag, first);
    this.setFlag(flag, heat, value).subscribe({
      next: (response) => {
        this.toast.showToast(
          `${response.updated_count} assignments ${this.stateText(flag, value)}`,
          'success',
        );
        this.store.refreshAssignments();
      },
      error: (error) => this.showFlagFailure(flag, error),
    });
  }

  /** Give every heat with this short name the opposite of the first one's state. */
  toggleGroup(flag: HeatFlag, shortName: string): void {
    const heats = this.store
      .heats()
      .filter((heat) => heat.short_name === shortName);
    if (heats.length === 0) return;

    const [first] = this.store.assignmentsShownFor(heats[0]);
    if (!first) {
      this.toast.showToast('No assignments in this group', 'warning');
      return;
    }

    const value = !this.isSet(flag, first);
    forkJoin(heats.map((heat) => this.setFlag(flag, heat, value))).subscribe({
      next: (responses) => {
        const updated = responses.reduce((sum, r) => sum + r.updated_count, 0);
        this.toast.showToast(
          `${updated} assignments ${this.stateText(flag, value)} across ${heats.length} heats`,
          'success',
        );
        this.store.refreshAssignments();
      },
      error: (error) => this.showFlagFailure(flag, error),
    });
  }

  /** Lock or publish every heat, or undo it when all of them already are. */
  toggleAll(flag: HeatFlag): void {
    const { verb } = FLAG_TEXT[flag];
    const heats = this.store.heatsWithAssignments();
    if (heats.length === 0) {
      this.toast.showToast(`No heats to ${verb}`, 'warning');
      return;
    }

    const value = !(flag === 'locked'
      ? this.store.allLocked()
      : this.store.allPublished());
    forkJoin(heats.map((heat) => this.setFlag(flag, heat, value))).subscribe({
      next: () => {
        this.toast.showToast(
          `All heats ${this.stateText(flag, value)}`,
          'success',
        );
        this.store.reload();
      },
      error: (error) => this.showFailure(`Failed to ${verb} heats`, error),
    });
  }

  private selectedEvent() {
    const ordinal = this.store.selectedOrdinal();
    if (!ordinal) {
      this.toast.showToast('Select an event first', 'warning');
      return null;
    }
    return {
      affiliate_id: this.config.affiliateId,
      year: this.config.year,
      ordinal,
    };
  }

  private runAssignment(
    request: Observable<apiAssignAthletesResponse | apiAssignJudgesResponse>,
    failure: string,
  ): void {
    this.store.busy.set(true);
    request.subscribe({
      next: async (result) => {
        await this.showAssignmentResult(result);
        this.reloadAfterAction();
      },
      error: (error) => {
        this.showFailure(failure, error);
        this.store.busy.set(false);
      },
    });
  }

  /** The reload takes over the spinner, so the old rows do not appear in between. */
  private reloadAfterAction(): void {
    this.store.reload();
    this.store.busy.set(false);
  }

  private async showAssignmentResult(
    result: Partial<apiAssignAthletesResponse & apiAssignJudgesResponse>,
  ): Promise<void> {
    let message = `Assignment Complete!

Heats Processed: ${result.heats_processed || 0}
Athletes Assigned: ${result.athletes_assigned || 0}
Judges Assigned: ${result.judges_assigned || 0}`;
    const skipped = result.skipped_athletes?.length ?? 0;
    if (skipped > 0) {
      message += `\n\nSkipped Athletes: ${skipped}`;
    }

    const alert = await this.alerts.create({
      header: 'Random Assignment Results',
      message,
      buttons: ['OK'],
    });
    await alert.present();
  }

  private isSet(flag: HeatFlag, assignment: apiHeatAssignmentModel): boolean {
    return flag === 'locked' ? assignment.is_locked : assignment.is_published;
  }

  private setFlag(
    flag: HeatFlag,
    heat: apiHeatsModel,
    value: boolean,
  ): Observable<apiToggleResponse> {
    return flag === 'locked'
      ? this.apiHeats.toggleLockedHeatsToggleLockedPost({
          body: { heat_id: heat.id, locked: value },
        })
      : this.apiHeats.togglePublishedHeatsTogglePublishedPost({
          body: { heat_id: heat.id, published: value },
        });
  }

  private stateText(flag: HeatFlag, value: boolean): string {
    return value ? FLAG_TEXT[flag].on : FLAG_TEXT[flag].off;
  }

  private showFlagFailure(flag: HeatFlag, error: unknown): void {
    this.showFailure(
      `Failed to update ${FLAG_TEXT[flag].verb} status`,
      error,
    );
  }

  private showFailure(message: string, error: unknown): void {
    console.error(message, error);
    this.toast.showToast(apiFailureMessage(message, error), 'danger');
  }
}
