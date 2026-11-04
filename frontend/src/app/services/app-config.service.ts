import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { AppConfig, configs, defaultConfig } from '../config/app.config';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class AppConfigService {
  private platformId = inject(PLATFORM_ID);
  private config: AppConfig;

  constructor() {
    this.config = configs[defaultConfig];

    if (isPlatformBrowser(this.platformId)) {
      const hostname = window.location.hostname;
      const subdomain = hostname.split('.')[0];
      const isLocalDev =
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        subdomain === '127' ||
        hostname.endsWith('.local');

      this.config = configs[subdomain] || configs[defaultConfig];

      if (isLocalDev) {
        this.config = {
          ...this.config,
          apiBaseUrl: 'http://localhost:8000',
        };
      }
    } else {
      // Prerender/SSR: default tenant + prerender API base
      this.config = {
        ...configs[defaultConfig],
        apiBaseUrl: environment.prerenderApiBaseUrl,
      };
    }
  }

  get affiliateId(): number {
    return this.config.affiliateId;
  }

  get affiliateName(): string {
    return this.config.affiliateName;
  }

  get apiBaseUrl(): string {
    return this.config.apiBaseUrl;
  }

  get year(): number {
    return this.config.year;
  }

  getConfig(): AppConfig {
    return { ...this.config };
  }
}
