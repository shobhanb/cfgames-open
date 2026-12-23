import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { IonButton, IonGrid, IonIcon, IonRow } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  cloudDoneOutline,
  cloudOfflineOutline,
  lockClosedOutline,
  lockOpenOutline,
  statsChartOutline,
} from 'ionicons/icons';
import { HeatGroup } from '../heat-views';

/**
 * The heading and grid for heats that share a short name, such as "Fri PM".
 * Its content is one ion-col per heat.
 */
@Component({
  selector: 'app-heat-group',
  templateUrl: './heat-group.component.html',
  styleUrls: ['./heat-group.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonButton, IonGrid, IonIcon, IonRow],
})
export class HeatGroupComponent {
  readonly group = input.required<HeatGroup>();

  readonly toggleLocked = output<void>();
  readonly togglePublished = output<void>();
  readonly showJudges = output<void>();

  /** The buttons show the state of the first heat in the group. */
  protected readonly firstHeat = computed(() => this.group().heats[0]);
  protected readonly empty = computed(
    () => this.firstHeat().assignments.length === 0,
  );

  constructor() {
    addIcons({
      cloudDoneOutline,
      cloudOfflineOutline,
      lockClosedOutline,
      lockOpenOutline,
      statsChartOutline,
    });
  }
}
