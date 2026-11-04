import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { ModalController, Platform } from '@ionic/angular';
import { InstallAppModalComponent } from '../shared/install-app-modal/install-app-modal.component';

@Injectable({
  providedIn: 'root',
})
export class AppInstallService {
  private modalController = inject(ModalController);
  private platform = inject(Platform);
  private platformId = inject(PLATFORM_ID);
  private readonly STORAGE_KEY = 'cf-games-install-prompt-hidden';

  readonly showInstallButton = signal(false);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    if (this.platform.is('pwa')) {
      this.showInstallButton.set(false);
    } else if (this.platform.is('ios') || this.platform.is('android')) {
      this.checkStoredPreference();
    }
  }

  private checkStoredPreference(): void {
    const storedPreference = localStorage.getItem(this.STORAGE_KEY);
    if (storedPreference === 'true') {
      this.showInstallButton.set(false);
    } else {
      this.showInstallButton.set(true);
    }
  }

  public dontShowAgain() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    localStorage.setItem(this.STORAGE_KEY, 'true');
    this.showInstallButton.set(false);
  }

  async showInstallModal() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const modal = await this.modalController.create({
      component: InstallAppModalComponent,
    });
    await modal.present();
  }
}
