// This file is required by karma.conf.js and loads recursively all the .spec and framework files

import 'zone.js/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { getTestBed } from '@angular/core/testing';
import {
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting
} from '@angular/platform-browser-dynamic/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';
import { ionicConfig } from './app/config/ionic.config';

// First, initialize the Angular testing environment.
getTestBed().initTestEnvironment(
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting(),
);

// What the app provides at bootstrap, without a backend or Firebase. Specs can add to it.
beforeEach(() => {
  getTestBed().configureTestingModule({
    providers: [
      provideZoneChangeDetection(),
      provideIonicAngular({ ...ionicConfig, animated: false }),
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
});
