import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import { apiAthleteService } from '../api/services';
import {
  Auth,
  user,
  IdTokenResult,
  sendEmailVerification,
  signOut,
  User,
} from '@angular/fire/auth';
import { apiAthleteDetail, apiFirebaseCustomClaims } from '../api/models';
import { FirebaseError } from '@angular/fire/app';
import { ToastService } from './toast.service';
import { Subscription } from 'rxjs';
import { AppConfigService } from './app-config.service';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private apiAthlete = inject(apiAthleteService);
  private toastService = inject(ToastService);
  private destroyRef = inject(DestroyRef);
  private config = inject(AppConfigService);

  private auth = inject(Auth, { optional: true });
  private userSubscription?: Subscription;

  readonly user = signal<User | null>(null);
  readonly userCustomClaims = signal<apiFirebaseCustomClaims | null>(null);
  readonly athlete = signal<apiAthleteDetail | null>(null);

  readonly userNameInitials = computed<string | null>(() => {
    const currentUser = this.user();
    if (currentUser && currentUser.displayName) {
      return currentUser.displayName
        .split(' ')
        .map((n) => n[0])
        .join('');
    }
    return null;
  });

  readonly verifiedUser = computed<boolean>(
    () =>
      (!!this.user() &&
        this.user()?.emailVerified &&
        this.userCustomClaims()?.affiliate_id === this.config.affiliateId) ||
      false
  );

  readonly adminUser = computed<boolean>(
    () =>
      (this.verifiedUser() && this.userCustomClaims()?.admin) ||
      this.userCustomClaims()?.super_admin ||
      false
  );

  readonly thisAffiliateUser = computed<boolean>(
    () => this.userCustomClaims()?.affiliate_id === this.config.affiliateId
  );

  private getCustomClaims(authUser: User | null, forceRefresh = false) {
    if (authUser) {
      authUser.getIdTokenResult(forceRefresh).then((value: IdTokenResult) => {
        const customClaims = value.claims;
        this.userCustomClaims.set({
          admin: customClaims['admin'] ? true : false,
          super_admin: customClaims['super_admin'] ? true : false,
          affiliate_id:
            typeof customClaims['affiliate_id'] === 'number'
              ? customClaims['affiliate_id']
              : null,
          affiliate_name:
            typeof customClaims['affiliate_name'] === 'string'
              ? customClaims['affiliate_name']
              : null,
          crossfit_id:
            typeof customClaims['crossfit_id'] === 'number'
              ? customClaims['crossfit_id']
              : null,
        });
      });

      if (authUser.emailVerified && (!this.athlete() || forceRefresh)) {
        this.getMyAthleteInfo();
      }
    } else {
      this.userCustomClaims.set(null);
      this.athlete.set(null);
    }
  }

  constructor() {
    if (!this.auth) {
      return;
    }

    const user$ = user(this.auth);
    this.userSubscription = user$.subscribe((currentUser) => {
      this.user.set(currentUser);

      if (currentUser) {
        this.getCustomClaims(currentUser);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.userSubscription?.unsubscribe();
    });

    effect(() => {
      if (this.user() && !this.userCustomClaims()) {
        this.getCustomClaims(this.user());
      }
    });
  }

  async logout() {
    if (!this.auth) {
      return;
    }
    await signOut(this.auth)
      .then(() => {
        this.toastService.showToast('Logged out', 'primary', '/', 1000);
        this.userCustomClaims.set(null);
        this.athlete.set(null);
      })
      .catch((err: FirebaseError) => {
        this.toastService.showToast(
          `Error logging out: ${err.message}`,
          'danger',
          null,
          1000
        );
      });
  }

  async getMyAthleteInfo(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.apiAthlete.getMyAthleteDataAthleteMeGet().subscribe({
        next: (data: apiAthleteDetail) => {
          this.athlete.set(data);
          resolve(true);
        },
        error: (err: Error) => {
          this.athlete.set(null);
          reject(err);
        },
      });
    });
  }

  async sendVerificationEmail() {
    if (!this.user()) {
      return;
    }
    sendEmailVerification(this.user()!)
      .then(() => {
        this.toastService.showToast(
          'Sent verification email',
          'success',
          null,
          1000
        );
      })
      .catch((err: FirebaseError) => {
        this.toastService.showToast(
          `Error sending verification email: ${err.message}`,
          'danger',
          null,
          1000
        );
      });
  }

  async forceRefreshToken() {
    if (!this.auth) {
      return;
    }
    const currentUser = this.auth.currentUser;
    if (currentUser) {
      await currentUser.reload().then(() => {
        currentUser.getIdToken(true).then(() => {
          this.user.update((existingUser) => {
            return existingUser
              ? { ...existingUser, emailVerified: currentUser.emailVerified }
              : null;
          });
          this.getCustomClaims(currentUser, true);
        });
      });
    }
  }
}
