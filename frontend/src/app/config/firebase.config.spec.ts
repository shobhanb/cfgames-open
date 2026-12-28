import { firebaseSettingsFor, productionFirebase } from './firebase.config';

describe('firebaseSettingsFor', () => {
  it('returns productionFirebase for cfmf.cfgames.site', () => {
    expect(firebaseSettingsFor('cfmf.cfgames.site')).toBe(productionFirebase);
    expect(productionFirebase.options.projectId).toBe('cfgames-21159');
  });

  it('returns productionFirebase for localhost', () => {
    expect(firebaseSettingsFor('localhost')).toBe(productionFirebase);
    expect(productionFirebase.options.projectId).toBe('cfgames-21159');
  });

  it('returns productionFirebase for an unknown host', () => {
    expect(firebaseSettingsFor('unknown.example')).toBe(productionFirebase);
    expect(productionFirebase.options.projectId).toBe('cfgames-21159');
  });
});
