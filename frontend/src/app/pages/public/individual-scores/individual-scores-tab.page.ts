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

@Component({
  selector: 'app-individual-scores-tab',
  templateUrl: './individual-scores-tab.page.html',
  styleUrls: ['./individual-scores-tab.page.scss'],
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
  ],
})
export class IndividualScoresTabPage implements OnInit {
  private eventService = inject(EventService);

  handleRefresh(event: CustomEvent) {
    this.eventService.getData();
    (event.target as HTMLIonRefresherElement).complete();
  }
  constructor() {}

  ngOnInit() {}
}
