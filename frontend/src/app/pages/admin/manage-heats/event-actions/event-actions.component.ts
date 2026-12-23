import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonCol,
  IonGrid,
  IonIcon,
  IonRow,
  IonSearchbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  cloudDoneOutline,
  lockClosedOutline,
  person,
  school,
  trash,
} from 'ionicons/icons';

/** The "Filters & Actions" card: search, and actions on every heat of the event. */
@Component({
  selector: 'app-event-actions',
  templateUrl: './event-actions.component.html',
  styleUrls: ['./event-actions.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    IonButton,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonCol,
    IonGrid,
    IonIcon,
    IonRow,
    IonSearchbar,
  ],
})
export class EventActionsComponent {
  readonly searchTerm = input.required<string>();
  readonly loading = input.required<boolean>();
  readonly hasAssignments = input.required<boolean>();
  readonly allLocked = input.required<boolean>();
  readonly allPublished = input.required<boolean>();

  readonly searchTermChange = output<string>();
  readonly assignAthletes = output<void>();
  readonly assignJudges = output<void>();
  readonly deleteUnlocked = output<void>();
  readonly toggleAllLocked = output<void>();
  readonly toggleAllPublished = output<void>();

  constructor() {
    addIcons({ cloudDoneOutline, lockClosedOutline, person, school, trash });
  }

  onSearch(event: Event): void {
    const { value } = event.target as HTMLIonSearchbarElement;
    this.searchTermChange.emit(value || '');
  }
}
