import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import {
  AppConfig,
  configs,
  defaultConfig,
  unknownConfig,
} from '../config/app.config';
import { environment } from '../../environments/environment';

export interface TenantConfigResponse {
  subdomain: string;
  affiliate_id: number;
  affiliate_name: string;
  year: number;
}

const TENANT_REQUEST_TIMEOUT_MS = 5000;

@Injectable({
  providedIn: 'root',
})
export class AppConfigService {
  private platformId = inject(PLATFORM_ID);
  private config: AppConfig;
  private subdomain = defaultConfig;
  private knownSubdomain = true;

  constructor() {
    this.config = configs[defaultConfig];

    if (isPlatformBrowser(this.platformId)) {
      const hostname = window.location.hostname;
      const subdomain = hostname.split('.')[0];
      const localDev =
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        subdomain === '127' ||
        hostname.endsWith('.local');

      this.subdomain = localDev ? defaultConfig : subdomain;
      this.knownSubdomain = localDev || Boolean(configs[this.subdomain]);
      this.config = this.fallbackConfig(this.subdomain);

      if (localDev) {
        this.config = {
          ...this.config,
          apiBaseUrl: 'http://localhost:8000',
        };
      } else {
        this.config = {
          ...this.config,
          apiBaseUrl: `${window.location.origin}/api`,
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

  /**
   * Load the gym for the current hostname from the backend before the app renders.
   * A failed request keeps the local fallback for a known subdomain.
   */
  async loadFromBackend(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort(),
      TENANT_REQUEST_TIMEOUT_MS,
    );

    try {
      const response = await fetch(
        `${this.config.apiBaseUrl}/affiliate_config/by-host`,
        {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        },
      );

      if (response.status === 404) {
        // An unknown host has no gym. A known host keeps its fallback if the
        // lookup route is unavailable.
        if (!this.knownSubdomain) {
          this.applyUnknownTenant();
        }
        return;
      }
      if (!response.ok) {
        return;
      }

      const tenant = (await response.json()) as TenantConfigResponse;
      if (
        typeof tenant.affiliate_id !== 'number' ||
        typeof tenant.affiliate_name !== 'string' ||
        typeof tenant.year !== 'number'
      ) {
        return;
      }

      this.config = {
        ...this.config,
        affiliateId: tenant.affiliate_id,
        affiliateName: tenant.affiliate_name,
        year: tenant.year,
      };
    } catch {
      // Keep the fallback chosen from the subdomain.
    } finally {
      window.clearTimeout(timeout);
    }
  }

  private fallbackConfig(subdomain: string): AppConfig {
    if (configs[subdomain]) {
      return { ...configs[subdomain] };
    }
    return {
      ...unknownConfig,
      apiBaseUrl: `${window.location.origin}/api`,
    };
  }

  private applyUnknownTenant(): void {
    this.config = {
      ...unknownConfig,
      apiBaseUrl: this.config.apiBaseUrl,
    };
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
