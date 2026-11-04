import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly THEME_KEY = 'dt-theme';
  private readonly LEGACY_THEME_KEY = 'cf-games-theme';
  private platformId = inject(PLATFORM_ID);
  private document = inject(DOCUMENT);
  themeToggle = signal<boolean>(false);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    let saved = localStorage.getItem(this.THEME_KEY);
    if (saved !== 'dark' && saved !== 'light') {
      const legacy = localStorage.getItem(this.LEGACY_THEME_KEY);
      if (legacy === 'dark' || legacy === 'light') {
        saved = legacy;
        localStorage.setItem(this.THEME_KEY, legacy);
        localStorage.removeItem(this.LEGACY_THEME_KEY);
      }
    }

    if (saved === 'dark' || saved === 'light') {
      this.initializeDarkTheme(saved === 'dark');
    } else {
      this.initializeDarkTheme(false);
    }
  }

  initializeDarkTheme(isDark: boolean) {
    this.themeToggle.set(isDark);
    this.toggleDarkTheme(isDark);
  }

  toggleTheme() {
    const newValue = !this.themeToggle();
    this.themeToggle.set(newValue);
    this.toggleDarkTheme(newValue);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(this.THEME_KEY, newValue ? 'dark' : 'light');
    }
  }

  private toggleDarkTheme(shouldAdd: boolean) {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.document.body.classList.toggle('dark', shouldAdd);
    this.document.documentElement.classList.toggle('ion-palette-dark', shouldAdd);
  }
}
