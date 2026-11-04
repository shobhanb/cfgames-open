import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import {
  IonContent,
  IonList,
  IonItem,
  IonIcon,
  IonLabel,
  IonMenu,
  IonButton,
  MenuController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  barChartOutline,
  barbellOutline,
  calendarOutline,
  fingerPrintOutline,
  flameOutline,
  homeOutline,
  peopleOutline,
  personOutline,
  podiumOutline,
  ribbonOutline,
  settingsOutline,
  trophyOutline,
} from 'ionicons/icons';
import { AppConfigService } from 'src/app/services/app-config.service';
import { AuthService } from 'src/app/services/auth.service';

@Component({
  selector: 'app-menu',
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    IonButton,
    IonLabel,
    IonIcon,
    IonItem,
    IonList,
    IonContent,
    IonMenu,
    RouterLink,
    RouterLinkActive,
  ],
})
export class MenuComponent {
  private appConfigService = inject(AppConfigService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private menuController = inject(MenuController);

  adminUser = this.authService.adminUser;
  verifiedUser = this.authService.verifiedUser;
  thisAffiliateUser = this.authService.thisAffiliateUser;

  affiliateName = this.appConfigService.affiliateName;
  year = this.appConfigService.year;

  constructor() {
    addIcons({
      homeOutline,
      barChartOutline,
      peopleOutline,
      podiumOutline,
      personOutline,
      fingerPrintOutline,
      settingsOutline,
      trophyOutline,
      flameOutline,
      ribbonOutline,
      calendarOutline,
      barbellOutline,
    });

    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        void this.menuController.close('main-menu');
      });
  }
}
