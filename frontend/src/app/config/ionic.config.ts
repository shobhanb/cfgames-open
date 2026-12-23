/** Ionic settings, shared by the app and its tests. */
export const ionicConfig = {
  mode: 'ios',
  swipeBackEnabled: false,
  // Overlays receive componentProps through setInput, so each name must be a real input.
  useSetInputAPI: true,
} as const;
