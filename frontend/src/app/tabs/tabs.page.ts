import { Component, inject } from '@angular/core';
import {
  IonTabs,
  IonIcon,
  IonTabBar,
  IonTabButton,
  IonLabel,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  trophy,
  barbell,
  people,
  person,
  lockOpen,
  home,
} from 'ionicons/icons';
import { AuthService } from '../services/auth.service';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
  standalone: true,
  imports: [
    IonTabBar,
    IonIcon,
    IonTabs,
    IonTabButton,
    IonLabel,
    RouterLink,
  ],
})
export class TabsPage {
  authService = inject(AuthService);

  constructor() {
    addIcons({ home, trophy, barbell, people, person, lockOpen });
  }
}
