import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
} from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonContent,
  IonList,
  IonItem,
  IonLabel,
  IonInput,
  ModalController,
} from '@ionic/angular';
import { apiHeatsSetupModel } from 'src/app/api/models';

/** What the modal returns with the role "confirm". Times are "HH:mm". */
export interface HeatConfigFormValue {
  startTime: string;
  endTime: string;
  interval: number;
  maxAthletes: number;
}

@Component({
  selector: 'app-edit-heat-config-modal',
  templateUrl: './edit-heat-config-modal.component.html',
  styleUrls: ['./edit-heat-config-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonInput,
  ],
})
export class EditHeatConfigModalComponent implements OnInit {
  private fb = inject(FormBuilder);
  private modalController = inject(ModalController);

  readonly config = input.required<apiHeatsSetupModel>();
  configForm!: FormGroup;

  ngOnInit() {
    const config = this.config();
    this.configForm = this.fb.group({
      startTime: [config.start_time.substring(0, 5), Validators.required],
      endTime: [config.end_time.substring(0, 5), Validators.required],
      interval: [
        config.interval,
        [Validators.required, Validators.min(5), Validators.max(120)],
      ],
      maxAthletes: [
        config.max_athletes || 10,
        [Validators.required, Validators.min(1), Validators.max(50)],
      ],
    });
  }

  cancel() {
    this.modalController.dismiss(null, 'cancel');
  }

  save() {
    if (this.configForm.valid) {
      this.modalController.dismiss(this.configForm.value, 'confirm');
    }
  }
}
