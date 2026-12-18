import {
  registerSettingsPersister,
  SPEECH_RATE_PRESETS,
  speechRateToPreset,
  useSettingsStore,
} from '@/store/settingsStore';

/**
 * Tests du store de réglages : thème, profil, voix (activation et vitesse
 * bornée), horaires, onboarding, persistance en écriture immédiate et
 * hydratation depuis la base.
 */

describe('settingsStore', () => {
  beforeEach(() => {
    // Remise à l'état par défaut entre les tests (store global partagé),
    // et retrait du persister pour ne pas écrire dans une base de test.
    registerSettingsPersister(null);
    useSettingsStore.setState({
      theme: 'system',
      profile: { civility: 'none', firstName: '' },
      voiceEnabled: true,
      speechRate: SPEECH_RATE_PRESETS.normal,
      wakeHour: 7,
      sleepHour: 22,
      defaultHour: 9,
      onboarded: false,
      settingsLoaded: false,
    });
  });

  it('change la préférence de thème', () => {
    useSettingsStore.getState().setTheme('dark');
    expect(useSettingsStore.getState().theme).toBe('dark');
  });

  it('change le profil de l\u2019utilisateur', () => {
    useSettingsStore.getState().setProfile({ civility: 'monsieur', firstName: 'Dylan' });
    expect(useSettingsStore.getState().profile).toEqual({
      civility: 'monsieur',
      firstName: 'Dylan',
    });
  });

  it('active et coupe la voix', () => {
    useSettingsStore.getState().setVoiceEnabled(false);
    expect(useSettingsStore.getState().voiceEnabled).toBe(false);
    useSettingsStore.getState().setVoiceEnabled(true);
    expect(useSettingsStore.getState().voiceEnabled).toBe(true);
  });

  it('borne la vitesse de voix entre 0.1 et 2', () => {
    useSettingsStore.getState().setSpeechRate(5);
    expect(useSettingsStore.getState().speechRate).toBe(2);

    useSettingsStore.getState().setSpeechRate(0);
    expect(useSettingsStore.getState().speechRate).toBe(0.1);

    useSettingsStore.getState().setSpeechRate(1.3);
    expect(useSettingsStore.getState().speechRate).toBe(1.3);
  });

  it('borne les horaires entre 0 et 23', () => {
    useSettingsStore.getState().setWakeHour(30);
    expect(useSettingsStore.getState().wakeHour).toBe(23);
    useSettingsStore.getState().setSleepHour(-5);
    expect(useSettingsStore.getState().sleepHour).toBe(0);
  });

  it('marque l\u2019onboarding comme terminé', () => {
    useSettingsStore.getState().setOnboarded(true);
    expect(useSettingsStore.getState().onboarded).toBe(true);
  });

  it('écrit chaque réglage modifié via le persister enregistré', () => {
    const persisted = new Map<string, string>();
    registerSettingsPersister((key, value) => {
      persisted.set(key, value);
    });

    useSettingsStore.getState().setTheme('dark');
    useSettingsStore.getState().setProfile({ civility: 'madame', firstName: 'Claire' });
    useSettingsStore.getState().setVoiceEnabled(false);
    useSettingsStore.getState().setWakeHour(6);

    expect(persisted.get('theme')).toBe('dark');
    expect(persisted.get('profile')).toBe(JSON.stringify({ civility: 'madame', firstName: 'Claire' }));
    expect(persisted.get('voiceEnabled')).toBe('0');
    expect(persisted.get('wakeHour')).toBe('6');
  });

  it('ne plante pas si le persister échoue', () => {
    registerSettingsPersister(() => {
      throw new Error('base fermée');
    });
    expect(() => useSettingsStore.getState().setTheme('dark')).not.toThrow();
    expect(useSettingsStore.getState().theme).toBe('dark');
  });

  it('hydrate les réglages chargés sans les réécrire', () => {
    const persisted = new Map<string, string>();
    registerSettingsPersister((key, value) => {
      persisted.set(key, value);
    });

    useSettingsStore.getState().hydrate({
      theme: 'dark',
      profile: { civility: 'monsieur', firstName: 'Dylan' },
      onboarded: true,
    });

    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(useSettingsStore.getState().onboarded).toBe(true);
    // Aucune écriture pendant l'hydratation (sinon boucle de persistance).
    expect(persisted.size).toBe(0);
    // `settingsLoaded` est posé séparément par le service de réglages.
    useSettingsStore.setState({ settingsLoaded: true });
    expect(useSettingsStore.getState().settingsLoaded).toBe(true);
  });
});

describe('speechRateToPreset', () => {
  it('retrouve le préréglage exact', () => {
    expect(speechRateToPreset(0.75)).toBe('slow');
    expect(speechRateToPreset(1)).toBe('normal');
    expect(speechRateToPreset(1.3)).toBe('fast');
  });

  it('retrouve le préréglage le plus proche pour une valeur arbitraire', () => {
    expect(speechRateToPreset(1.1)).toBe('normal');
    expect(speechRateToPreset(1.25)).toBe('fast');
    expect(speechRateToPreset(0.5)).toBe('slow');
  });
});
