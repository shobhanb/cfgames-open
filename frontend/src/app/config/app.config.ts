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
  enduro: {
    affiliateId: 2539,
    affiliateName: 'Crossfit Enduro',
    apiBaseUrl: 'https://enduro.cfgames.site/api',
    year: 2026,
  },
  itcf: {
    affiliateId: 22847,
    affiliateName: 'I Think Crossfit',
    apiBaseUrl: 'https://itcf.cfgames.site/api',
    year: 2026,
  },
  '9one': {
    affiliateId: 29255,
    affiliateName: 'Crossfit 9 One',
    apiBaseUrl: 'https://9one.cfgames.site/api',
    year: 2026,
  },
  kaali: {
    affiliateId: 27414,
    affiliateName: 'Crossfit Kaali',
    apiBaseUrl: 'https://kaali.cfgames.site/api',
    year: 2026,
  },
  blackfire: {
    affiliateId: 13774,
    affiliateName: 'Crossfit Blackfire',
    apiBaseUrl: 'https://blackfire.cfgames.site/api',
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
