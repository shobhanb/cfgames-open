import { Component, inject, OnInit } from '@angular/core';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
} from '@ionic/angular';
import { EventListComponent } from '../../../shared/event-list/event-list.component';
import { EventService } from 'src/app/services/event.service';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';
import { AppConfigService } from 'src/app/services/app-config.service';
import { RouterLink } from '@angular/router';
import { addIcons } from 'ionicons';
import { star } from 'ionicons/icons';

@Component({
  selector: 'app-team-scores-tab',
  templateUrl: './team-scores-tab.page.html',
  styleUrls: ['./team-scores-tab.page.scss'],
  standalone: true,
  imports: [
    IonCardSubtitle,
    IonCardTitle,
    IonCardHeader,
    IonCard,
    IonRefresherContent,
    IonRefresher,
    IonContent,
    EventListComponent,
    PageToolbarComponent,
    RouterLink,
  ],
})
export class TeamScoresTabPage implements OnInit {
  private eventService = inject(EventService);
  config = inject(AppConfigService);

  constructor() {
    addIcons({ star });
  }

  handleRefresh(event: CustomEvent) {
    this.eventService.getData();
    (event.target as HTMLIonRefresherElement).complete();
  }

  ngOnInit() {}
}
