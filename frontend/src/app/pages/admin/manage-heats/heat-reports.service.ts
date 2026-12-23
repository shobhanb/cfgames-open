import { inject, Injectable, Type } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { AthleteDataService } from 'src/app/services/athlete-data.service';
import { JudgeDataService } from 'src/app/services/judge-data.service';
import { AthletePrefsModalComponent } from './athlete-prefs-modal/athlete-prefs-modal.component';
import { countJudges, summarizePreferences } from './heat-views';
import { JudgeAvailabilityModalComponent } from './judge-availability-modal/judge-availability-modal.component';
import { JudgeSummaryModalComponent } from './judge-summary-modal/judge-summary-modal.component';
import { ManageHeatsStore } from './manage-heats.store';
import { UnassignedAthletesModalComponent } from './unassigned-athletes-modal/unassigned-athletes-modal.component';

/** Opens the read-only modals of the manage-heats page. */
@Injectable()
export class HeatReportsService {
  private readonly store = inject(ManageHeatsStore);
  private readonly athleteData = inject(AthleteDataService);
  private readonly judgeData = inject(JudgeDataService);
  private readonly modals = inject(ModalController);

  /** How many heats each judge has among the heats with this short name. */
  showJudgesOfGroup(shortName: string): Promise<void> {
    const heatIds = new Set(
      this.store
        .heats()
        .filter((heat) => heat.short_name === shortName)
        .map((heat) => heat.id),
    );
    const names = this.store
      .eventAssignments()
      .filter((a) => heatIds.has(a.heat_id))
      .map((a) => a.judge_name)
      .filter((name): name is string => !!name);
    return this.showJudgeSummary(shortName, names);
  }

  /** How many heats each judge has in the event, with a line for rows without a judge. */
  showJudgesOfEvent(): Promise<void> {
    const names = this.store
      .eventAssignments()
      .map((a) => a.judge_name || 'Unassigned');
    return this.showJudgeSummary('All Heats', names);
  }

  showUnassignedAthletes(): Promise<void> {
    return this.open(UnassignedAthletesModalComponent, {
      unassignedAthletes: this.store.unassignedAthletes(),
    });
  }

  showAthletePreferences(): Promise<void> {
    return this.open(
      AthletePrefsModalComponent,
      summarizePreferences(
        this.store.athletePrefs(),
        this.athleteData.athleteData(),
      ),
    );
  }

  showJudgeAvailability(): Promise<void> {
    return this.open(JudgeAvailabilityModalComponent);
  }

  private showJudgeSummary(title: string, names: string[]): Promise<void> {
    return this.open(JudgeSummaryModalComponent, {
      shortName: title,
      judgeSummary: countJudges(names),
      allJudgeNames: this.judgeData.judgeNames(),
    });
  }

  private async open(
    component: Type<unknown>,
    inputs?: Record<string, unknown>,
  ): Promise<void> {
    // Ionic passes these to the component through setInput; see config/ionic.config.ts.
    const modal = await this.modals.create({ component, componentProps: inputs });
    await modal.present();
  }
}
