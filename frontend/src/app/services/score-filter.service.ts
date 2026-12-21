import { effect, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { AffiliateConfigService } from './affiliate-config.service';

export const GENDERS = ['M', 'F'] as const;

export type Gender = (typeof GENDERS)[number];
export type AgeCategory = string;

export interface ScoreFilter {
  gender: Gender;
  ageCategory: AgeCategory;
  team: string;
}

@Injectable({
  providedIn: 'root',
})
export class ScoreFilterService {
  private authService = inject(AuthService);
  private affiliateConfig = inject(AffiliateConfigService);

  private _scoreFilter = signal<ScoreFilter>({
    gender: 'F',
    ageCategory: 'Open',
    team: 'All',
  });

  readonly filter = this._scoreFilter.asReadonly();

  setFilter(filter: {
    gender?: Gender;
    ageCategory?: AgeCategory;
    team?: string;
  }) {
    this._scoreFilter.update((value: ScoreFilter) => {
      return {
        gender: filter.gender || value.gender,
        ageCategory: filter.ageCategory || value.ageCategory,
        team: filter.team || value.team,
      };
    });
  }

  /** Ordered age categories for the current affiliate+year (from AffiliateConfig). */
  getAgeCategories(_year?: number): readonly AgeCategory[] {
    return this.affiliateConfig.ageCategoryNames();
  }

  validateCategory(category: AgeCategory, _year?: number): AgeCategory {
    const validCategories = this.getAgeCategories();
    if (validCategories.includes(category)) {
      return category;
    }

    // Legacy Masters ↔ Masters 35-45/45-55 mapping when switching seasons
    if (category === 'Masters') {
      const split = validCategories.find((c) => c.startsWith('Masters 35'));
      if (split) {
        return split;
      }
    }
    if (category === 'Masters 35-45' || category === 'Masters 45-55') {
      if (validCategories.includes('Masters')) {
        return 'Masters';
      }
    }

    return validCategories.includes('Open')
      ? 'Open'
      : (validCategories[0] ?? 'Open');
  }

  constructor() {
    effect(() => {
      if (this.authService.athlete()) {
        this.setFilter({
          gender: this.authService.athlete()?.gender,
          ageCategory: this.authService.athlete()?.age_category,
          team: this.authService.athlete()?.team_name,
        });
      }
    });

    // When config loads, ensure current filter category is valid for this tenant/year
    effect(() => {
      const categories = this.affiliateConfig.ageCategoryNames();
      if (!categories.length) {
        return;
      }
      const current = this._scoreFilter().ageCategory;
      if (!categories.includes(current)) {
        this.setFilter({
          ageCategory: this.validateCategory(current),
        });
      }
    });
  }
}
