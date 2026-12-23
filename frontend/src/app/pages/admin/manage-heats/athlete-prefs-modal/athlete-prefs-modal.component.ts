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
  IonButtons,
  IonButton,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonBadge,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  ModalController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { person, statsChart, close } from 'ionicons/icons';
import { AthletePreference, PreferenceCount } from '../heat-views';

@Component({
  selector: 'app-athlete-prefs-modal',
  templateUrl: './athlete-prefs-modal.component.html',
  styleUrls: ['./athlete-prefs-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButtons,
    IonButton,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonBadge,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
  ],
})
export class AthletePrefsModalComponent {
  private readonly modalController = inject(ModalController);

  readonly athletePrefs = input.required<AthletePreference[]>();
  readonly summary = input.required<PreferenceCount[]>();

  // Group athletes by their first preference
  readonly groupedAthletes = computed(() => {
    const athletes = this.athletePrefs();
    const groups = new Map<string, AthletePreference[]>();

    athletes.forEach((athlete) => {
      const firstPref = athlete.firstPreference;
      const existing = groups.get(firstPref) || [];
      existing.push(athlete);
      groups.set(firstPref, existing);
    });

    // Convert to array and sort by preference name
    return Array.from(groups.entries())
      .map(([preference, athletes]) => ({
        preference,
        athletes: athletes.sort((a, b) =>
          a.athleteName.localeCompare(b.athleteName)
        ),
      }))
      .sort((a, b) => a.preference.localeCompare(b.preference));
  });

  constructor() {
    addIcons({ person, statsChart, close });
  }

  scrollToPreference(preference: string) {
    const elementId = `pref-${preference}`;
    const element = document.getElementById(elementId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  dismiss() {
    this.modalController.dismiss();
  }
}
