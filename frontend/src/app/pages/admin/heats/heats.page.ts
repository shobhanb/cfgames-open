import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonBackButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSelect,
  IonSelectOption,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent,
} from '@ionic/angular';
import { ToolbarButtonsComponent } from 'src/app/shared/toolbar-buttons/toolbar-buttons.component';
import { EventHeatsCardComponent } from './event-heats-card/event-heats-card.component';
import { HeatGroupCardComponent } from './heat-group-card/heat-group-card.component';
import { HeatSetupCardComponent } from './heat-setup-card/heat-setup-card.component';
import { HeatsEditorService } from './heats-editor.service';
import { HeatsStore } from './heats.store';

@Component({
  selector: 'app-heats',
  templateUrl: './heats.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HeatsStore, HeatsEditorService],
  imports: [
    EventHeatsCardComponent,
    FormsModule,
    HeatGroupCardComponent,
    HeatSetupCardComponent,
    IonBackButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonSelect,
    IonSelectOption,
    IonSkeletonText,
    IonTitle,
    IonToolbar,
    ToolbarButtonsComponent,
  ],
})
export class HeatsPage {
  protected readonly store = inject(HeatsStore);
  protected readonly editor = inject(HeatsEditorService);

  protected handleRefresh(event: RefresherCustomEvent): void {
    this.store.reloadHeats();
    event.target.complete();
  }
}
