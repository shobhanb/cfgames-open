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
  IonItem,
  IonLabel,
  IonList,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { createOutline, trashOutline } from 'ionicons/icons';
import { apiHeatsModel } from 'src/app/api/models';
import { HeatSession } from '../heat-sessions';

/** One session, such as "Fri PM", with a line for each heat. */
@Component({
  selector: 'app-heat-group-card',
  templateUrl: './heat-group-card.component.html',
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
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
export class HeatGroupCardComponent {
  readonly session = input.required<HeatSession>();
  readonly edit = output<apiHeatsModel>();
  readonly delete = output<apiHeatsModel>();

  constructor() {
    addIcons({ createOutline, trashOutline });
  }
}
