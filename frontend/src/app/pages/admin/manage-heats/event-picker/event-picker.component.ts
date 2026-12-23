import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonItem,
  IonSelect,
  IonSelectOption,
} from '@ionic/angular';
import { apiEventsModel } from 'src/app/api/models';

@Component({
  selector: 'app-event-picker',
  templateUrl: './event-picker.component.html',
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonItem,
    IonSelect,
    IonSelectOption,
  ],
})
export class EventPickerComponent {
  readonly events = input.required<apiEventsModel[]>();
  readonly selectedOrdinal = input.required<number | null>();
  readonly eventSelected = output<number>();
}
