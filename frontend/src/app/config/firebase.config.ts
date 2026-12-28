import { FirebaseOptions } from '@angular/fire/app';

export interface FirebaseSettings {
  options: FirebaseOptions;
  // The Web Push public key is safe to commit; empty means push is unavailable.
  vapidKey: string;
}

export const productionFirebase: FirebaseSettings = {
  options: {
    projectId: 'cfgames-21159',
    appId: '1:1092072319564:web:ce35e0c777ac7944c662e9',
    storageBucket: 'cfgames-21159.firebasestorage.app',
    apiKey: 'AIzaSyA3VWbAqJ3a-ST09Svnk3g2_Tv0j_CvddQ',
    authDomain: 'cfgames-21159.firebaseapp.com',
    messagingSenderId: '1092072319564',
    measurementId: 'G-QSRXKEWN90',
  },
  vapidKey: '',
};

export const settingsByHost: Record<string, FirebaseSettings> = {};

export function firebaseSettingsFor(hostname: string): FirebaseSettings {
  return settingsByHost[hostname] ?? productionFirebase;
}
