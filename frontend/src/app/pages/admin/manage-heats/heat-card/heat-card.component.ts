import { DatePipe } from '@angular/common';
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
  IonIcon,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  cloudDoneOutline,
  cloudOfflineOutline,
  createOutline,
  lockClosedOutline,
  lockOpenOutline,
  person,
} from 'ionicons/icons';
import { apiHeatAssignmentModel } from 'src/app/api/models';
import { AssignmentRowComponent } from '../assignment-row/assignment-row.component';
import { HeatView } from '../heat-views';

/** One heat: its start time, lock and publish buttons, and table of athletes and judges. */
@Component({
  selector: 'app-heat-card',
  templateUrl: './heat-card.component.html',
  styleUrls: ['./heat-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AssignmentRowComponent,
    DatePipe,
    IonButton,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonIcon,
  ],
})
export class HeatCardComponent {
  readonly view = input.required<HeatView>();
  readonly highlightedName = input.required<string | null>();

  readonly changeTime = output<void>();
  readonly toggleLocked = output<void>();
  readonly togglePublished = output<void>();
  readonly addAthlete = output<void>();
  readonly changeAthlete = output<apiHeatAssignmentModel>();
  readonly changeJudge = output<apiHeatAssignmentModel>();
  readonly removeAssignment = output<apiHeatAssignmentModel>();
  readonly highlight = output<string | null>();

  constructor() {
    addIcons({
      add,
      cloudDoneOutline,
      cloudOfflineOutline,
      createOutline,
      lockClosedOutline,
      lockOpenOutline,
      person,
    });
  }
}
