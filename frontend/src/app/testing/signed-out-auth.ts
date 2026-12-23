import { Provider } from '@angular/core';
import { Auth } from '@angular/fire/auth';

/** Firebase Auth with nobody signed in, for pages that cannot be created without it. */
export function provideSignedOutAuth(): Provider {
  const unsubscribe = () => undefined;
  return {
    provide: Auth,
    useValue: {
      currentUser: null,
      onAuthStateChanged: () => unsubscribe,
      onIdTokenChanged: () => unsubscribe,
    },
  };
}
