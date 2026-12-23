import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonPopover,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { AssignmentView } from '../heat-views';

/**
 * One table row: an athlete, their judge, and a remove button. Clicking a name changes it.
 * Right-clicking a name highlights that person everywhere, and an athlete's also shows their
 * time preferences.
 */
@Component({
  // Table rows cannot be wrapped in another element, so this is an attribute on the row.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'tr[app-assignment-row]',
  templateUrl: './assignment-row.component.html',
  styleUrls: ['./assignment-row.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonButton,
    IonContent,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonPopover,
  ],
})
export class AssignmentRowComponent {
  readonly row = input.required<AssignmentView>();
  readonly locked = input.required<boolean>();
  readonly highlightedName = input.required<string | null>();

  readonly changeAthlete = output<void>();
  readonly changeJudge = output<void>();
  readonly remove = output<void>();
  readonly highlight = output<string | null>();

  protected readonly assignment = computed(() => this.row().assignment);

  /** The athlete's name, followed by which of their preferences they were given. */
  protected readonly athleteText = computed(() => {
    const { athlete_name: name, preference_nbr: preference } =
      this.assignment();
    if (!name) return 'Assign Athlete';
    return preference ? `${name} (${preference})` : name;
  });

  constructor() {
    addIcons({ close });
  }

  protected isHighlighted(name: string | null): boolean {
    return !!name && name === this.highlightedName();
  }

  protected onRightClick(event: Event, name: string | null): void {
    event.preventDefault();
    this.highlight.emit(name);
  }
}
