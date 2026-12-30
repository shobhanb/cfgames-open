export interface AppConfig {
  affiliateId: number;
  affiliateName: string;
  apiBaseUrl: string;
  year: number;
}

/**
 * Used when the backend tenant lookup cannot be reached.
 * The backend tenant table is the source of truth while it is available.
 */
export const configs: { [key: string]: AppConfig } = {
  cfmf: {
    affiliateId: 31316,
    affiliateName: 'Crossfit Monkey Flag',
    apiBaseUrl: 'https://cfmf.cfgames.site/api',
    year: 2026,
  },
};

export const defaultConfig = 'cfmf';

export const unknownConfig: AppConfig = {
  affiliateId: 0,
  affiliateName: 'Unknown gym',
  apiBaseUrl: '/api',
  year: 2026,
};
