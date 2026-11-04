import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { chatbubbleEllipsesOutline } from 'ionicons/icons';
import { apiAppreciationService } from 'src/app/api/services';
import {
  apiErrorDetail,
  apiErrorStatusText,
} from 'src/app/services/api-call.util';
import { AppConfigService } from 'src/app/services/app-config.service';
import { EventService } from 'src/app/services/event.service';
import { ToastService } from 'src/app/services/toast.service';
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component';
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component';
import { PageToolbarComponent } from 'src/app/shared/page-toolbar/page-toolbar.component';

@Component({
  selector: 'app-my-appreciation-text',
  templateUrl: './my-appreciation-text.page.html',
  styleUrls: ['./my-appreciation-text.page.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    PageToolbarComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    IonSkeletonText,
  ],
})
export class MyAppreciationTextPage {
  private readonly apiAppreciation = inject(apiAppreciationService);
  private readonly toastService = inject(ToastService);
  private readonly config = inject(AppConfigService);
  readonly eventService = inject(EventService);

  readonly currentYear = this.config.year;

  private readonly comments = rxResource({
    params: () => ({ year: this.config.year }),
    stream: ({ params }) =>
      this.apiAppreciation.getMyAppreciationTextAppreciationMyAppreciationTextGet(
        { year: params.year },
      ),
  });

  readonly dataLoaded = computed(
    () =>
      this.comments.status() === 'resolved' ||
      this.comments.status() === 'error',
  );

  readonly groupedResults = computed(() => {
    const grouped = new Map<
      number,
      { ordinal: number; year: number; texts: string[] }
    >();

    for (const result of this.comments.value() ?? []) {
      const existing = grouped.get(result.ordinal);
      if (!existing) {
        grouped.set(result.ordinal, {
          ordinal: result.ordinal,
          year: result.year,
          texts: result.text ? [result.text] : [],
        });
        continue;
      }
      if (result.text) {
        existing.texts.push(result.text);
      }
    }

    return Array.from(grouped.values()).sort((a, b) => b.ordinal - a.ordinal);
  });

  readonly hasResults = computed(() => this.groupedResults().length > 0);

  constructor() {
    addIcons({ chatbubbleEllipsesOutline });

    effect(() => {
      const err = this.comments.error();
      if (!err) {
        return;
      }
      console.error(err);
      this.toastService.showError(
        'Failed to load appreciation comments: ' +
          (apiErrorDetail(err) ||
            apiErrorStatusText(err, 'Check backend is running.')),
      );
    });
  }

  handleRefresh(event: CustomEvent) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
    this.comments.reload();
    (event.target as HTMLIonRefresherElement).complete();
  }

  eventLabel(ordinal: number, year: number): string {
    return (
      this.eventService.getWeekendEventName(ordinal, year) ??
      `${year}.${ordinal}`
    );
  }
}
