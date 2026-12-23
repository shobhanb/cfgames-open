import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonIcon,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { addCircleOutline, addOutline, trashOutline } from 'ionicons/icons';
import { apiEventsModel } from 'src/app/api/models';

/** The "Heats for ..." card: how many heats the event has, and buttons to create or clear them. */
@Component({
  selector: 'app-event-heats-card',
  templateUrl: './event-heats-card.component.html',
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    IonBadge,
    IonButton,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonIcon,
  ],
})
export class EventHeatsCardComponent {
  readonly event = input.required<apiEventsModel>();
  readonly heatCount = input.required<number>();
  readonly hasSetup = input.required<boolean>();

  readonly generate = output<void>();
  readonly add = output<void>();
  readonly deleteAll = output<void>();

  constructor() {
    addIcons({ addCircleOutline, addOutline, trashOutline });
  }
}
