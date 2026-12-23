import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonList,
  IonItem,
  IonLabel,
  IonButtons,
  IonButton,
  ModalController,
} from '@ionic/angular';
import { JudgeCount } from '../heat-views';

@Component({
  selector: 'app-judge-summary-modal',
  templateUrl: './judge-summary-modal.component.html',
  styleUrls: ['./judge-summary-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonButtons,
    IonButton,
  ],
})
export class JudgeSummaryModalComponent {
  private readonly modalController = inject(ModalController);

  readonly shortName = input.required<string>();
  readonly judgeSummary = input.required<JudgeCount[]>();
  readonly allJudgeNames = input.required<string[]>();

  // Computed signal that includes all judges, even those with 0 assignments
  readonly completeSummary = computed(() => {
    const assignedJudges = new Set(this.judgeSummary().map((j) => j.judgeName));

    // Add judges with 0 assignments
    const unassignedJudges = this.allJudgeNames()
      .filter((name) => !assignedJudges.has(name))
      .map((name) => ({ judgeName: name, count: 0 }));

    // Combine and sort: assigned judges first (by count desc), then unassigned (alphabetically)
    const assigned = [...this.judgeSummary()].sort((a, b) => b.count - a.count);
    const unassigned = unassignedJudges.sort((a, b) =>
      a.judgeName.localeCompare(b.judgeName)
    );

    return [...assigned, ...unassigned];
  });

  dismiss() {
    this.modalController.dismiss();
  }
}
