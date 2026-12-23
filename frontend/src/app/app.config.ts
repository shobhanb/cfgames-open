import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideZoneChangeDetection,
} from '@angular/core';
import {
  RouteReuseStrategy,
  provideRouter,
  withComponentInputBinding,
  withPreloading,
  PreloadAllModules,
} from '@angular/router';
import {
  IonicRouteStrategy,
  provideIonicAngular,
} from '@ionic/angular';
import { routes } from './app.routes';
import { ApiConfiguration } from './api/api-configuration';
import {
  provideHttpClient,
  withFetch,
  withInterceptors,
  withXhr,
} from '@angular/common/http';
import { authInterceptor } from './providers/auth.interceptor';
import { errorInterceptor } from './providers/error.interceptor';
import { AppConfigService } from './services/app-config.service';
import { ionicConfig } from './config/ionic.config';
import { provideServiceWorker } from '@angular/service-worker';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getAuth, provideAuth } from '@angular/fire/auth';
import { provideClientHydration } from '@angular/platform-browser';

const firebaseConfig = {
  projectId: 'cfgames-21159',
  appId: '1:1092072319564:web:ce35e0c777ac7944c662e9',
  storageBucket: 'cfgames-21159.firebasestorage.app',
  apiKey: 'AIzaSyA3VWbAqJ3a-ST09Svnk3g2_Tv0j_CvddQ',
  authDomain: 'cfgames-21159.firebaseapp.com',
  messagingSenderId: '1092072319564',
  measurementId: 'G-QSRXKEWN90',
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection(),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(ionicConfig),
    provideRouter(
      routes,
      withPreloading(PreloadAllModules),
      withComponentInputBinding()
    ),
    AppConfigService,
    provideAppInitializer(() => inject(AppConfigService).loadFromBackend()),
    {
      provide: ApiConfiguration,
      useFactory: (appConfigService: AppConfigService) => {
        const configuration = new ApiConfiguration();
        configuration.rootUrl = appConfigService.apiBaseUrl;
        return configuration;
      },
      deps: [AppConfigService],
    },
  ],
};

export const browserAppConfig: ApplicationConfig = {
  providers: [
    provideClientHydration(),
    provideHttpClient(
      withXhr(),
      withInterceptors([authInterceptor, errorInterceptor])
    ),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:3000',
    }),
    provideFirebaseApp(() => initializeApp(firebaseConfig)),
    provideAuth(() => getAuth()),
  ],
};

export const serverAppConfig: ApplicationConfig = {
  providers: [provideHttpClient(withFetch())],
};
