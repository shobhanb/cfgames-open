import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
  IonCardContent,
  IonButton,
  IonRefresher,
  IonRefresherContent,
  IonIcon,
  ModalController,
  IonText,
} from '@ionic/angular';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';
import {
  apiAthleteService,
  apiCfgamesService,
  apiHomeBlogService,
} from 'src/app/api/services';
import {
  apiAthleteSummaryCounts,
  apiEventsModel,
  apiHomeBlogModel,
} from 'src/app/api/models';
import { RouterLink } from '@angular/router';
import { AppInstallService } from 'src/app/services/app-install.service';
import { addIcons } from 'ionicons';
import {
  closeOutline,
  downloadOutline,
  flameOutline,
  peopleOutline,
  podiumOutline,
  trophyOutline,
} from 'ionicons/icons';
import { AuthService } from 'src/app/services/auth.service';
import { AppConfigService } from 'src/app/services/app-config.service';
import { LearnComponent } from './learn/learn.component';
import { EventService } from 'src/app/services/event.service';

@Component({
  selector: 'app-home-tab',
  templateUrl: './home-tab.page.html',
  styleUrls: ['./home-tab.page.scss'],
  standalone: true,
  imports: [
    IonIcon,
    IonRefresherContent,
    IonRefresher,
    IonButton,
    IonCardContent,
    IonCardSubtitle,
    IonCardTitle,
    IonCardHeader,
    IonCard,
    IonContent,
    CommonModule,
    FormsModule,
    PageToolbarComponent,
    RouterLink,
    IonText,
  ],
})
export class HomeTabPage implements OnInit {
  private apiHomeBlog = inject(apiHomeBlogService);
  config = inject(AppConfigService);
  private modalController = inject(ModalController);
  private apiAthlete = inject(apiAthleteService);
  private cfGamesData = inject(apiCfgamesService);
  eventService = inject(EventService);

  authService = inject(AuthService);
  appInstallService = inject(AppInstallService);

  blogData = signal<apiHomeBlogModel[]>([]);

  athleteCountsData = signal<apiAthleteSummaryCounts[] | null>(null);

  cfGamesDataTimestamp = signal<Date | null>(null);

  welcomeMessage = `Welcome to ${this.config.affiliateName}'s Community Cup for the CF Open.`;

  showHeatEvent = signal<apiEventsModel | null>(null);
  randomStickerSrc = signal<string | null>(null);

  constructor() {
    addIcons({
      closeOutline,
      downloadOutline,
      trophyOutline,
      peopleOutline,
      podiumOutline,
      flameOutline,
    });

    // Reactively calculate showHeatOrdinal when event data loads
    effect(() => {
      const allEvents = this.eventService.allEventsData();
      if (allEvents.length > 0) {
        this.calculateShowHeatOrdinal();
      }
    });

    this.setRandomSticker();
  }

  dataLoaded = signal<boolean>(false);

  ngOnInit() {
    this.getData();
  }

  private setRandomSticker() {
    const stickers = [
      'acting.jpeg',
      'ajay.jpeg',
      'ankit2.jpeg',
      'ankitsmile.jpeg',
      'ankitspread.jpeg',
      'arman.jpeg',
      'arman2.jpeg',
      'arman3.jpeg',
      'arman4.jpeg',
      'arman5.jpeg',
      'bhaktifood.jpeg',
      'bhaktisun.jpeg',
      'bhargav.jpeg',
      'bsb.gif',
      'dashy.gif',
      'detaali.jpeg',
      'euu.jpeg',
      'hands.gif',
      'kt.jpeg',
      'kt1.jpeg',
      'kt2.jpeg',
      'ktdance.gif',
      'ktdevil.jpeg',
      'ktrecovering.jpeg',
      'nikhil.jpeg',
      'nonono.gif',
      'norepgirls.jpeg',
      'pawale.jpeg',
      'revnono.gif',
      'revshh.jpeg',
      'revwtf.jpeg',
      'saee.gif',
      'shobdj.gif',
      'shobjudge.jpeg',
      'shoblight.gif',
      'shobpaan.jpeg',
      'shobrevbeard.jpeg',
      'shobrevpink.jpeg',
      'shobsun1.jpeg',
      'shobsun2.jpeg',
      'tanaya.jpeg',
      'tchai.jpeg',
      'tfood.jpeg',
      'viren1.jpeg',
      'viren2.jpeg',
      'woahrow.jpeg',
      'tbhakti.jpeg',
      'shobnikhil.jpeg',
      'akshat.jpeg',
      'shobvein.jpeg',
      'shobsticker.jpeg',
      'ankiteyes.jpeg',
    ];
    const randomSticker = stickers[Math.floor(Math.random() * stickers.length)];
    const probabilityToShow = 0.75; //  chance to show a sticker
    if (Math.random() < probabilityToShow) {
      this.randomStickerSrc.set(`images/stickers/${randomSticker}`);
    } else {
      this.randomStickerSrc.set(null);
    }
  }

  handleRefresh(event: CustomEvent) {
    this.dataLoaded.set(false);
    this.getData();
    this.setRandomSticker();
    (event.target as HTMLIonRefresherElement).complete();
  }

  private calculateShowHeatOrdinal() {
    const preDays = 2;
    const postDays = 5;
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Reset time to midnight for accurate date comparison

    const currentYearAllEvents = this.eventService.currentYearAllEvents();
    let matchingEvent: apiEventsModel | null = null;

    for (const event of currentYearAllEvents) {
      if (event.start_date) {
        const startDate = new Date(event.start_date);
        startDate.setHours(0, 0, 0, 0);

        const diffInMs = today.getTime() - startDate.getTime();
        const diffInDays = diffInMs / (1000 * 60 * 60 * 24);

        // Check if today is between 3 days before and 4 days after
        if (diffInDays >= -preDays && diffInDays <= postDays) {
          matchingEvent = event;
          break;
        }
      }
    }

    this.showHeatEvent.set(matchingEvent);
  }

  getData() {
    this.apiHomeBlog
      .getHomeBlogHomeBlogGet({
        affiliate_id: this.config.affiliateId,
        year: this.config.year,
      })
      .subscribe({
        next: (data) => {
          this.blogData.set(
            data.sort(
              (a: apiHomeBlogModel, b: apiHomeBlogModel) =>
                new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime(),
            ),
          );
          this.dataLoaded.set(true);
        },
      });

    this.apiAthlete
      .getCountsSummaryAthleteSummaryGet({
        affiliate_id: this.config.affiliateId,
      })
      .subscribe({
        next: (data: apiAthleteSummaryCounts[]) => {
          this.athleteCountsData.set(data);
        },
        error: (error) => {
          console.error(
            'Error fetching athlete summary counts:',
            error.error?.detail,
          );
          this.athleteCountsData.set(null);
        },
      });

    this.cfGamesData
      .getCfGamesDataEndpointCfgamesDataAffiliateIdYearGet({
        affiliate_id: this.config.affiliateId,
        year: this.config.year,
      })
      .subscribe({
        next: (data) => {
          if (data && data.length > 0) {
            const utcDate = new Date(data[0].timestamp + '+0000');
            this.cfGamesDataTimestamp.set(utcDate);
          }
        },
        error: (error) => {
          console.error(
            'Error fetching CF Games data timestamp:',
            error.error?.detail,
          );
          this.cfGamesDataTimestamp.set(null);
        },
      });
  }

  async onClickLearnMore() {
    const modal = await this.modalController.create({
      component: LearnComponent,
    });

    await modal.present();
  }
}
