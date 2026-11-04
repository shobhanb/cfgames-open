import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  effect,
  inject,
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import {
  IonIcon,
  IonLabel,
  IonTabBar,
  IonTabButton,
  MenuController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  homeOutline,
  menuOutline,
  peopleOutline,
  personOutline,
  podiumOutline,
  trophyOutline,
} from 'ionicons/icons';
import { AuthService } from 'src/app/services/auth.service';

@Component({
  selector: 'app-tab-bar',
  templateUrl: './tab-bar.component.html',
  styleUrls: ['./tab-bar.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    IonTabBar,
    IonTabButton,
    IonIcon,
    IonLabel,
    RouterLink,
    RouterLinkActive,
  ],
})
export class TabBarComponent {
  private router = inject(Router);
  private menuController = inject(MenuController);
  private document = inject(DOCUMENT);
  private platformId = inject(PLATFORM_ID);
  private authService = inject(AuthService);

  showMeTab = computed(
    () => this.authService.verifiedUser() && this.authService.thisAffiliateUser()
  );

  private currentUrl = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => (e as NavigationEnd).urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  tabBarVisible = computed(() => {
    const path = this.currentUrl().split('?')[0];
    if (path.startsWith('/auth') || path.startsWith('/admin')) {
      return false;
    }
    return true;
  });

  constructor() {
    addIcons({
      homeOutline,
      trophyOutline,
      peopleOutline,
      podiumOutline,
      personOutline,
      menuOutline,
    });

    if (isPlatformBrowser(this.platformId)) {
      effect(() => {
        this.document.body.classList.toggle(
          'tab-bar-visible',
          this.tabBarVisible()
        );
      });
    }
  }

  async openMenu() {
    await this.menuController.open('main-menu');
  }
}
