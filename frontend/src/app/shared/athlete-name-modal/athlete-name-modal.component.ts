import {
  Component,
  computed,
  inject,
  input,
  OnInit,
  Signal,
  signal,
} from '@angular/core';

import {
  ModalController,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonContent,
  IonSearchbar,
  IonList,
  IonItem,
} from '@ionic/angular';

@Component({
  selector: 'app-athlete-name-modal',
  templateUrl: './athlete-name-modal.component.html',
  styleUrls: ['./athlete-name-modal.component.scss'],
  imports: [
    IonItem,
    IonList,
    IonSearchbar,
    IonContent,
    IonButton,
    IonButtons,
    IonTitle,
    IonToolbar,
    IonHeader,
  ],
})
export class AthleteNameModalComponent implements OnInit {
  modalController = inject(ModalController);
  /** A signal, so that names loaded after the modal opens still appear. */
  athleteNames = input.required<Signal<string[]>>();

  searchText = signal<string | null>(null);

  filteredNames = computed<string[]>(() => {
    const names = this.athleteNames()();
    const search = this.searchText();
    return search
      ? names.filter((name) => name.toLowerCase().includes(search))
      : names;
  });

  onSearchBarInput(event: Event) {
    const target = event.target as HTMLIonSearchbarElement;
    this.searchText.set(target.value?.toLowerCase() || null);
  }

  selectName(name: string) {
    this.modalController.dismiss(name);
  }

  close() {
    this.modalController.dismiss();
  }

  constructor() {}

  ngOnInit() {}
}
