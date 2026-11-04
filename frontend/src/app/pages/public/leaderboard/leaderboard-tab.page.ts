import { Component, inject } from '@angular/core';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonCard,
  IonCardTitle,
  IonCardHeader,
  IonCardSubtitle,
} from '@ionic/angular';
import { EventListComponent } from '../../../shared/event-list/event-list.component';
import { EventService } from 'src/app/services/event.service';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';

@Component({
  selector: 'app-leaderboard-tab',
  templateUrl: './leaderboard-tab.page.html',
  styleUrls: ['./leaderboard-tab.page.scss'],
  standalone: true,
  imports: [
    IonCardSubtitle,
    IonCardHeader,
    IonCardTitle,
    IonCard,
    IonRefresherContent,
    IonRefresher,
    IonContent,
    EventListComponent,
    PageToolbarComponent,
  ],
})
export class LeaderboardTabPage {
  private eventService = inject(EventService);

  handleRefresh(event: CustomEvent) {
    this.eventService.getData();
    (event.target as HTMLIonRefresherElement).complete();
  }
}
