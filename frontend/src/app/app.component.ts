import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  PLATFORM_ID,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { ToastComponent } from './shared/toast/toast.component';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { AlertService } from './services/alert.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonApp, IonRouterOutlet, ToastComponent],
})
export class AppComponent {
  private swUpdate = inject(SwUpdate, { optional: true });
  private alertService = inject(AlertService);
  private router = inject(Router);
  private document = inject(DOCUMENT);
  private platformId = inject(PLATFORM_ID);

  /** iOS slide transitions flash on desktop; enable only on mobile. */
  pageAnimationsEnabled = isPlatformBrowser(this.platformId)
    ? !window.matchMedia('(min-width: 769px)').matches
    : false;

  /**
   * Skip Ionic's second animation on browser popstate (iOS PWA swipe-back).
   */
  suppressPageAnimationForHistoryNav = false;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.suppressPageAnimationForHistoryNav =
          event.navigationTrigger === 'popstate';
      } else if (event instanceof NavigationEnd) {
        this.suppressPageAnimationForHistoryNav = false;
      }
    });

    if (this.swUpdate?.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(
          filter(
            (evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'
          ),
          takeUntilDestroyed()
        )
        .subscribe(async () => {
          const shouldReload = await this.alertService.showConfirm(
            'Update Available',
            'A new version is available. Reload to update?',
            'Reload',
            'Later'
          );
          if (shouldReload) {
            this.document.defaultView?.location.reload();
          }
        });
    }
  }
}
