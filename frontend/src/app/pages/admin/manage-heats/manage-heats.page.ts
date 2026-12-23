import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
} from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCol,
  IonContent,
  IonHeader,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent,
} from '@ionic/angular';
import { JudgeDataService } from 'src/app/services/judge-data.service';
import { ToolbarButtonsComponent } from 'src/app/shared/toolbar-buttons/toolbar-buttons.component';
import { AssignmentEditorService } from './assignment-editor.service';
import { AssignmentSummaryComponent } from './assignment-summary/assignment-summary.component';
import { EventActionsComponent } from './event-actions/event-actions.component';
import { EventPickerComponent } from './event-picker/event-picker.component';
import { HeatActionsService } from './heat-actions.service';
import { HeatCardComponent } from './heat-card/heat-card.component';
import { HeatGroupComponent } from './heat-group/heat-group.component';
import { HeatReportsService } from './heat-reports.service';
import { ManageHeatsStore } from './manage-heats.store';

@Component({
  selector: 'app-manage-heats',
  templateUrl: './manage-heats.page.html',
  styleUrls: ['./manage-heats.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    ManageHeatsStore,
    HeatActionsService,
    AssignmentEditorService,
    HeatReportsService,
  ],
  imports: [
    AssignmentSummaryComponent,
    EventActionsComponent,
    EventPickerComponent,
    HeatCardComponent,
    HeatGroupComponent,
    IonBackButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCol,
    IonContent,
    IonHeader,
    IonRefresher,
    IonRefresherContent,
    IonSpinner,
    IonTitle,
    IonToolbar,
    ToolbarButtonsComponent,
  ],
})
export class ManageHeatsPage implements OnInit {
  protected readonly store = inject(ManageHeatsStore);
  protected readonly actions = inject(HeatActionsService);
  protected readonly editor = inject(AssignmentEditorService);
  protected readonly reports = inject(HeatReportsService);
  private readonly judgeData = inject(JudgeDataService);

  ngOnInit(): void {
    this.judgeData.loadJudges();
  }

  protected handleRefresh(event: RefresherCustomEvent): void {
    this.store.reload();
    event.target.complete();
  }
}
