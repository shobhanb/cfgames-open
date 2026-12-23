import { inject, Injectable } from '@angular/core';
import { AlertController, ModalController } from '@ionic/angular';
import { Observable } from 'rxjs';
import {
  apiEventsModel,
  apiHeatsModel,
  apiHeatsSetupModel,
} from 'src/app/api/models';
import { apiHeatsService, apiHeatsSetupService } from 'src/app/api/services';
import { apiFailureMessage } from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { toDateTimeInputValue } from 'src/app/services/date-time.util';
import { ToastService } from 'src/app/services/toast.service';
import {
  EditHeatConfigModalComponent,
  HeatConfigFormValue,
} from './edit-heat-config-modal/edit-heat-config-modal.component';
import { HeatsStore } from './heats.store';

const DEFAULT_MAX_ATHLETES = 10;

/** Creates, edits and deletes the selected event's heats, and edits the gym's weekly setup. */
@Injectable()
export class HeatsEditorService {
  private readonly store = inject(HeatsStore);
  private readonly apiHeats = inject(apiHeatsService);
  private readonly apiHeatsSetup = inject(apiHeatsSetupService);
  private readonly config = inject(AppConfigService);
  private readonly toast = inject(ToastService);
  private readonly alerts = inject(AlertController);
  private readonly modals = inject(ModalController);

  /** Create the event's heats from the weekly setup. The server works out the dates. */
  generateHeats(): void {
    const event = this.eventOrWarn();
    if (!event) return;
    if (this.store.setups().length === 0) {
      this.toast.showToast('No heat setup found for this affiliate', 'warning');
      return;
    }
    if (!event.start_date) {
      this.toast.showToast('Event has no start date configured', 'danger');
      return;
    }
    this.save(
      this.apiHeats.generateHeatsFromSetupHeatsGeneratePost(this.keyOf(event)),
      (heats) => `${heats.length} heats created successfully`,
      'Error generating heats',
    );
  }

  async addHeat(): Promise<void> {
    const event = this.eventOrWarn();
    if (!event) return;

    const alert = await this.alerts.create({
      header: 'Add Heat',
      inputs: [
        {
          name: 'shortName',
          type: 'text',
          placeholder: 'Heat Short Name (e.g., Fri AM)',
          label: 'Short Name',
        },
        { name: 'startTime', type: 'datetime-local', label: 'Start Time' },
        this.maxAthletesInput(DEFAULT_MAX_ATHLETES),
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Add',
          handler: ({ shortName, startTime, maxAthletes }) => {
            if (!shortName || !startTime) {
              this.toast.showToast('Please fill all fields', 'warning');
              return false;
            }
            this.save(
              this.apiHeats.createNewHeatHeatsPost({
                body: {
                  ...this.keyOf(event),
                  start_time: startTime,
                  short_name: shortName,
                  max_athletes:
                    parseInt(maxAthletes, 10) || DEFAULT_MAX_ATHLETES,
                },
              }),
              () => 'Heat added successfully',
              'Error adding heat',
            );
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  async editHeat(heat: apiHeatsModel): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Edit Heat',
      inputs: [
        {
          name: 'startTime',
          type: 'datetime-local',
          value: toDateTimeInputValue(heat.start_time),
          label: 'Start Time',
        },
        this.maxAthletesInput(heat.max_athletes || DEFAULT_MAX_ATHLETES),
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Update',
          handler: ({ startTime, maxAthletes }) =>
            this.save(
              this.apiHeats.updateExistingHeatHeatsYearAffiliateIdOrdinalStartTimePatch(
                {
                  ...this.pathOf(heat),
                  body: {
                    start_time: startTime,
                    max_athletes: parseInt(maxAthletes, 10),
                  },
                },
              ),
              () => 'Heat updated successfully',
              'Error updating heat',
            ),
        },
      ],
    });
    await alert.present();
  }

  async deleteHeat(heat: apiHeatsModel): Promise<void> {
    const startTime = new Date(heat.start_time).toLocaleString();
    await this.confirmDelete(
      'Confirm Delete',
      `Delete heat at ${startTime}?`,
      'Delete',
      () =>
        this.save(
          this.apiHeats.deleteExistingHeatHeatsYearAffiliateIdOrdinalStartTimeDelete(
            this.pathOf(heat),
          ),
          () => 'Heat deleted successfully',
          'Error deleting heat',
        ),
    );
  }

  async deleteAllHeats(): Promise<void> {
    const event = this.store.selectedEvent();
    const count = this.store.heats().length;
    if (!event || count === 0) return;

    await this.confirmDelete(
      'Confirm Delete All',
      `Delete all ${count} heats for ${event.event}?`,
      'Delete All',
      () =>
        this.save(
          this.apiHeats.deleteHeatsBulkHeatsBulkDelete(this.keyOf(event)),
          (result) =>
            `All ${result['deleted_count'] || 0} heats deleted successfully`,
          'Error deleting heats',
        ),
    );
  }

  /** Edit one line of the weekly setup. Heats that already exist do not change. */
  async editSetup(setup: apiHeatsSetupModel): Promise<void> {
    const modal = await this.modals.create({
      component: EditHeatConfigModalComponent,
      componentProps: { config: setup },
    });
    await modal.present();

    const { data, role } = await modal.onWillDismiss<HeatConfigFormValue>();
    if (role !== 'confirm' || !data) return;
    this.save(
      this.apiHeatsSetup.updateExistingHeatsSetupHeatsSetupHeatIdPatch({
        heat_id: setup.id,
        body: {
          start_time: `${data.startTime}:00`,
          end_time: `${data.endTime}:00`,
          interval: Math.trunc(data.interval),
          max_athletes: Math.trunc(data.maxAthletes),
        },
      }),
      () => 'Heat configuration updated successfully',
      'Error updating heat configuration',
      () => this.store.reloadSetups(),
    );
  }

  private eventOrWarn(): apiEventsModel | null {
    const event = this.store.selectedEvent();
    if (!event) {
      this.toast.showToast('Please select an event first', 'warning');
    }
    return event;
  }

  private keyOf(event: apiEventsModel) {
    return {
      year: this.config.year,
      affiliate_id: this.config.affiliateId,
      ordinal: event.ordinal,
    };
  }

  private pathOf({ year, affiliate_id, ordinal, start_time }: apiHeatsModel) {
    return { year, affiliate_id, ordinal, start_time };
  }

  private maxAthletesInput(value: number) {
    return {
      name: 'maxAthletes',
      type: 'number' as const,
      value,
      label: 'Max Athletes',
      min: 1,
      max: 50,
    };
  }

  private async confirmDelete(
    header: string,
    message: string,
    confirmText: string,
    handler: () => void,
  ): Promise<void> {
    const alert = await this.alerts.create({
      header,
      message,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: confirmText, role: 'destructive', handler },
      ],
    });
    await alert.present();
  }

  private save<T>(
    request: Observable<T>,
    success: (result: T) => string,
    failure: string,
    reload: () => void = () => this.store.reloadHeats(),
  ): void {
    request.subscribe({
      next: (result) => {
        this.toast.showToast(success(result), 'success');
        reload();
      },
      error: (error) => {
        console.error(failure, error);
        this.toast.showToast(apiFailureMessage(failure, error), 'danger');
      },
    });
  }
}
