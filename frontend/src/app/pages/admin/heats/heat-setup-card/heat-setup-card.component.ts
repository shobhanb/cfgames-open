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
  IonItem,
  IonLabel,
  IonList,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { createOutline } from 'ionicons/icons';
import { apiHeatsSetupModel } from 'src/app/api/models';

/** The "Heat Configuration" card: the weekly setup that heats are generated from. */
@Component({
  selector: 'app-heat-setup-card',
  templateUrl: './heat-setup-card.component.html',
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonButton,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
  ],
})
export class HeatSetupCardComponent {
  readonly setups = input.required<apiHeatsSetupModel[]>();
  readonly edit = output<apiHeatsSetupModel>();

  constructor() {
    addIcons({ createOutline });
  }
}
