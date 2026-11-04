import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  IonChip,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSelect,
  IonSelectOption,
  IonSkeletonText,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  checkmarkCircle,
  diamondOutline,
  manOutline,
  peopleOutline,
  ribbonOutline,
  womanOutline,
} from 'ionicons/icons';
import { apiAthleteDetail } from 'src/app/api/models';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { AthleteDataService } from 'src/app/services/athlete-data.service';
import { AuthService } from 'src/app/services/auth.service';
import { HelperFunctionsService } from 'src/app/services/helper-functions.service';
import { ScoreFilterService } from 'src/app/services/score-filter.service';
import { ToastService } from 'src/app/services/toast.service';
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';
import { TeamNamePipe } from 'src/app/pipes/team-name.pipe';

@Component({
  selector: 'app-my-team',
  templateUrl: './my-team.page.html',
  styleUrls: ['./my-team.page.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    PageToolbarComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    TeamNamePipe,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonSelect,
    IonSelectOption,
    IonList,
    IonItem,
    IonLabel,
    IonChip,
    IonIcon,
    IonSkeletonText,
  ],
})
export class MyTeamPage implements OnInit {
  private readonly helperFunctions = inject(HelperFunctionsService);
  private readonly authService = inject(AuthService);
  private readonly athleteDataService = inject(AthleteDataService);
  private readonly toastService = inject(ToastService);
  readonly config = inject(AppConfigService);
  readonly scoreFilter = inject(ScoreFilterService);

  readonly dataLoaded = computed(() => !this.athleteDataService.loading());
  readonly loadFailed = signal(false);

  readonly myTeamName = computed(
    () => this.authService.athlete()?.team_name || '',
  );

  readonly ageCategories = computed(() =>
    this.scoreFilter.getAgeCategories(this.config.year),
  );

  readonly teamSectionTitle = computed(() =>
    this.scoreFilter.filter().team.replace(/^\s*\d+\.?\s*/, ''),
  );

  readonly teamsList = computed(() => [
    'All',
    ...this.athleteDataService
      .athleteData()
      .map((athlete) => athlete.team_name)
      .filter(this.helperFunctions.filterUnique),
  ]);

  readonly filteredAthletes = computed(() =>
    this.athleteDataService
      .athleteData()
      .filter(
        (value) =>
          this.scoreFilter.filter().team === 'All' ||
          value.team_name === this.scoreFilter.filter().team,
      )
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  readonly athletesByGender = computed(() => {
    const athletes = this.filteredAthletes();
    return {
      M: athletes.filter((a) => a.gender === 'M'),
      F: athletes.filter((a) => a.gender === 'F'),
    };
  });

  readonly summaryMetrics = computed(() => {
    const athletes = this.filteredAthletes();
    const categories = this.ageCategories();
    const male: Record<string, number> = {};
    const female: Record<string, number> = {};

    for (const cat of categories) {
      male[cat] = athletes.filter(
        (a) => a.gender === 'M' && a.age_category === cat,
      ).length;
      female[cat] = athletes.filter(
        (a) => a.gender === 'F' && a.age_category === cat,
      ).length;
    }

    return {
      total: athletes.length,
      male,
      female,
      judges: athletes.filter((a) => a.judge).length,
    };
  });

  constructor() {
    addIcons({
      manOutline,
      womanOutline,
      peopleOutline,
      ribbonOutline,
      diamondOutline,
      checkmarkCircle,
    });
  }

  ngOnInit() {
    void this.loadData();
  }

  handleRefresh(event: CustomEvent) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
    void this.loadData().finally(() =>
      (event.target as HTMLIonRefresherElement).complete(),
    );
  }

  private async loadData() {
    this.loadFailed.set(false);
    try {
      await this.athleteDataService.getData();
      const team = this.myTeamName();
      if (team) {
        this.scoreFilter.setFilter({ team });
      }
    } catch (err) {
      console.error(err);
      this.loadFailed.set(true);
      this.toastService.showError(
        'Error loading team roster: ' +
          (apiErrorDetail(err) ||
            apiErrorStatusText(err, 'Check backend is running.')),
      );
    }
  }

  onSelectionChanged(event: CustomEvent) {
    this.scoreFilter.setFilter({ team: event.detail.value });
  }

  categoryLabel(category: string): string {
    return category.replace('Masters ', '');
  }

  getNth(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  roleIcon(athlete: apiAthleteDetail): string | null {
    if (athlete.team_role === 2) {
      return 'ribbon-outline';
    }
    if (athlete.team_role === 1) {
      return 'diamond-outline';
    }
    return null;
  }
}
