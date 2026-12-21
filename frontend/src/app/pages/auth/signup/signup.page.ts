import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  email,
  form,
  FormField,
  minLength,
  required,
} from '@angular/forms/signals';
import {
  IonContent,
  IonItem,
  IonList,
  IonInput,
  IonInputPasswordToggle,
  IonButton,
  IonButtons,
  IonSelect,
  IonSelectOption,
  IonLabel,
  IonNote,
  IonListHeader,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonModal,
} from '@ionic/angular';
import { apiAthleteService, apiFireauthService } from 'src/app/api/services';
import { apiAffiliateAthlete } from 'src/app/api/models';
import { HelperFunctionsService } from 'src/app/services/helper-functions.service';
import { CreateUserFireauthSignupPost$Params } from 'src/app/api/fn/fireauth/create-user-fireauth-signup-post';
import { ToastService } from 'src/app/services/toast.service';
import {
  Auth,
  sendEmailVerification,
  signInWithEmailAndPassword,
  UserCredential,
} from '@angular/fire/auth';
import { LoadingService } from 'src/app/services/loading.service';
import { FirebaseError } from '@angular/fire/app';
import { AthleteNameModalService } from 'src/app/services/athlete-name-modal.service';
import { RouterLink } from '@angular/router';
import { AppConfigService } from 'src/app/services/app-config.service';
import { SignupCredentialsFormModel } from 'src/app/shared/models/form-models';

@Component({
  selector: 'app-signup',
  templateUrl: './signup.page.html',
  styleUrls: ['./signup.page.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    IonCardContent,
    IonCardTitle,
    IonCardHeader,
    IonCard,
    IonTitle,
    IonToolbar,
    IonHeader,
    IonListHeader,
    IonNote,
    IonLabel,
    IonButton,
    IonButtons,
    IonList,
    IonItem,
    IonContent,
    IonInputPasswordToggle,
    IonInput,
    IonSelect,
    IonSelectOption,
    FormField,
    RouterLink,
    IonModal,
  ],
})
export class SignupPage implements OnInit {
  private apiAthlete = inject(apiAthleteService);
  private apiAuth = inject(apiFireauthService);
  private fireAuth = inject(Auth);
  private loadingService = inject(LoadingService);
  private toastService = inject(ToastService);
  private helperFunctions = inject(HelperFunctionsService);
  private athleteNameModalService = inject(AthleteNameModalService);
  config = inject(AppConfigService);

  readonly showAssignAthleteForm = signal<boolean>(true);
  readonly isNameNotFoundModalOpen = signal<boolean>(false);

  readonly selectedAthleteName = signal<string | null>(null);
  readonly selectedCrossfitId = signal<number | null>(null);

  readonly selectedAffiliateId = this.config.affiliateId;
  readonly selectedAffiliateName = this.config.affiliateName;

  private athleteData = signal<apiAffiliateAthlete[]>([]);

  signupModel = signal<SignupCredentialsFormModel>({
    email: '',
    password: '',
  });

  signupForm = form(this.signupModel, (schemaPath) => {
    required(schemaPath.email, { message: 'Email is required' });
    email(schemaPath.email, { message: 'Enter a valid email address' });
    required(schemaPath.password, { message: 'Password is required' });
    minLength(schemaPath.password, 6, {
      message: 'Password must be at least 6 characters',
    });
  });

  readonly athleteNames = computed<string[]>(() =>
    this.athleteData()
      .map((value: apiAffiliateAthlete) => value.name)
      .filter(this.helperFunctions.filterUnique)
  );

  readonly athleteCrossfitIds = computed<number[]>(() =>
    this.athleteData()
      .filter(
        (value: apiAffiliateAthlete) =>
          value.name === this.selectedAthleteName()
      )
      .map((value: apiAffiliateAthlete) => value.crossfit_id)
  );

  assignAthleteFormValid = computed<boolean>(
    () => !!this.selectedAthleteName() && !!this.selectedCrossfitId()
  );

  async openAthleteSelectModal() {
    const selectedName =
      await this.athleteNameModalService.openAthleteSelectModal(
        this.athleteNames
      );

    if (selectedName) {
      this.selectedAthleteName.set(selectedName);
      this.selectedCrossfitId.set(
        this.athleteCrossfitIds().length === 1
          ? this.athleteCrossfitIds()[0]
          : null
      );
    }
  }

  onAthleteCrossfitIdChange(event: CustomEvent) {
    this.selectedCrossfitId.set(event.detail.value);
  }

  onSubmitAssignAthleteForm() {
    if (this.selectedAthleteName() && this.selectedCrossfitId()) {
      this.showAssignAthleteForm.set(false);
    }
  }

  onClickNotYou() {
    this.selectedAthleteName.set(null);
    this.selectedCrossfitId.set(null);
    this.showAssignAthleteForm.set(true);
  }

  isSignupFormValid() {
    return (
      !!this.selectedAffiliateId &&
      !!this.selectedAffiliateName &&
      !!this.selectedAthleteName() &&
      !!this.selectedCrossfitId() &&
      this.signupForm().valid() &&
      this.signupForm().dirty()
    );
  }

  async onSubmitSignupForm() {
    if (!this.isSignupFormValid()) {
      return;
    }

    const credentials = this.signupModel();
    this.loadingService.showLoading('Signing up');

    const params: CreateUserFireauthSignupPost$Params = {
      body: {
        affiliate_id: this.selectedAffiliateId,
        affiliate_name: this.selectedAffiliateName,
        display_name: this.selectedAthleteName()!,
        crossfit_id: Number(this.selectedCrossfitId()!),
        email: credentials.email,
        password: credentials.password,
      },
    };

    this.apiAuth.createUserFireauthSignupPost(params).subscribe({
      next: () => {
        this.loadingService.showLoading('Signed up. Logging in');
        signInWithEmailAndPassword(
          this.fireAuth,
          params.body.email,
          params.body.password
        )
          .then((value: UserCredential) => {
            this.loadingService.showLoading(
              `Logged in. Sending verification email to ${value.user.email}`
            );
            sendEmailVerification(value.user)
              .then(() => {
                this.loadingService.dismissLoading();
                this.toastService.showToast(
                  'Check your email for verification link',
                  'success',
                  '/',
                  3000
                );
              })
              .catch((err: FirebaseError) => {
                this.loadingService.dismissLoading();
                this.toastService.showToast(
                  'Error sending verification email: ' + err.message,
                  'danger',
                  '/',
                  3000
                );
              });
          })
          .catch((err: FirebaseError) => {
            console.error(err);
            this.loadingService.dismissLoading();
            this.toastService.showToast(
              'Error logging in: ' + err.message,
              'danger',
              '/',
              3000
            );
          });
      },
      error: (err: any) => {
        console.error(err);
        this.loadingService.dismissLoading();
        this.toastService.showToast(
          'Error signing up: ' + err.message,
          'danger',
          '/',
          3000
        );
      },
    });
  }

  ngOnInit() {
    this.apiAthlete
      .getAthleteListAthleteListGet({
        affiliate_id: this.config.affiliateId,
        year: this.config.year,
      })
      .subscribe({
        next: (value: apiAffiliateAthlete[]) => {
          this.athleteData.set(
            value.sort((a: apiAffiliateAthlete, b: apiAffiliateAthlete) => {
              if (a.name === b.name) {
                return a.crossfit_id - b.crossfit_id;
              }
              return a.name > b.name ? 1 : -1;
            })
          );
        },
        error: (err: any) => {
          console.error(err);
          this.toastService.showToast(
            `Error getting athlete list: ${err.message}`,
            'danger',
            null,
            5000
          );
        },
      });
  }

  openNameNotFoundModal() {
    this.isNameNotFoundModalOpen.set(true);
  }

  closeNameNotFoundModal() {
    this.isNameNotFoundModalOpen.set(false);
  }
}
