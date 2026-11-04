import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { email, form, FormField, required } from '@angular/forms/signals';
import {
  IonContent,
  IonButton,
  IonInput,
  IonInputPasswordToggle,
  IonItem,
  IonList,
} from '@ionic/angular';
import { RouterLink } from '@angular/router';
import {
  Auth,
  signInWithEmailAndPassword,
  UserCredential,
} from '@angular/fire/auth';
import { AuthService } from 'src/app/services/auth.service';
import { LoadingService } from 'src/app/services/loading.service';
import { ToastService } from 'src/app/services/toast.service';
import { FirebaseError } from '@angular/fire/app';
import { AppConfigService } from 'src/app/services/app-config.service';
import { LoginFormModel } from 'src/app/shared/models/form-models';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    IonList,
    IonItem,
    IonInput,
    IonButton,
    IonContent,
    IonInputPasswordToggle,
    FormField,
    RouterLink,
  ],
})
export class LoginPage {
  private fireAuth = inject(Auth);
  private authService = inject(AuthService);
  private loadingService = inject(LoadingService);
  private toastService = inject(ToastService);
  config = inject(AppConfigService);

  loginModel = signal<LoginFormModel>({
    email: '',
    password: '',
  });

  loginForm = form(this.loginModel, (schemaPath) => {
    required(schemaPath.email, { message: 'Email is required' });
    email(schemaPath.email, { message: 'Enter a valid email address' });
    required(schemaPath.password, { message: 'Password is required' });
  });

  isLoginFormValid() {
    return this.loginForm().valid() && this.loginForm().dirty();
  }

  onClickLogin() {
    if (!this.isLoginFormValid()) {
      return;
    }

    const credentials = this.loginModel();
    this.loadingService.showLoading('Logging in');

    signInWithEmailAndPassword(
      this.fireAuth,
      credentials.email,
      credentials.password
    )
      .then((value: UserCredential) => {
        if (value.user.emailVerified) {
          this.loadingService.showLoading('Getting athlete info');
          this.authService
            .getMyAthleteInfo()
            .then(() => {
              this.loadingService.dismissLoading();
              this.toastService.showToast(
                `Logged in as ${value.user.displayName}`,
                'success',
                '/',
                1000
              );
            })
            .catch((err) => {
              this.loadingService.dismissLoading();
              this.toastService.showToast(
                `Error loading athlete info: ${err.message}`,
                'danger',
                '/',
                3000
              );
            });
        } else {
          this.loadingService.dismissLoading();
          this.toastService.showToast(
            'Logged in. Please verify your email',
            'warning',
            '/',
            5000
          );
        }
      })
      .catch((err: FirebaseError) => {
        console.error(err);
        this.loadingService.dismissLoading();
        this.toastService.showToast(
          `Error logging in: ${err.message}`,
          'danger',
          '/',
          3000
        );
      });
  }
}
