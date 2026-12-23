import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonCol,
  IonGrid,
  IonRow,
} from '@ionic/angular';
import { AssignmentTotals } from '../heat-views';

/** The "Assignment Summary" card: the event's totals, with buttons for the detailed lists. */
@Component({
  selector: 'app-assignment-summary',
  templateUrl: './assignment-summary.component.html',
  styleUrls: ['./assignment-summary.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonButton,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonCol,
    IonGrid,
    IonRow,
  ],
})
export class AssignmentSummaryComponent {
  readonly totals = input.required<AssignmentTotals>();

  readonly showUnassignedAthletes = output<void>();
  readonly showJudges = output<void>();
  readonly showAthletePreferences = output<void>();
  readonly showJudgeAvailability = output<void>();
}
