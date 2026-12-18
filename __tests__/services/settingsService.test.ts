import { createTestDatabase } from '../helpers/testDb';

import {
  loadSettingsIntoStore,
} from '@/services/settingsService';
import { createSettingsRepository } from '@/repositories/settingsRepository';
import { registerSettingsPersister, useSettingsStore } from '@/store/settingsStore';

/**
 * Tests du service des réglages : chargement depuis la base vers le store,
 * valeurs invalides ignorées, et persistance en écriture immédiate.
 * La base est simulée par un mock de `@/db/client` : le service tourne sur
 * une vraie base SQLite en mémoire, sans module natif Expo.
 */

const mockDb = createTestDatabase();

jest.mock('@/db/client', () => ({
  getDatabase: jest.fn(async () => mockDb),
}));

describe('loadSettingsIntoStore', () => {
  beforeEach(() => {
    // Base réglages vierge à chaque test : table vidée, store réinitialisé.
    mockDb.runSync('DELETE FROM settings');
    registerSettingsPersister(null);
    useSettingsStore.setState({
      theme: 'system',
      assistantTone: 'calm',
      assistantVoice: '',
      profile: { civility: 'none', firstName: '' },
      voiceEnabled: true,
      speechRate: 1,
      wakeHour: 7,
      sleepHour: 22,
      defaultHour: 9,
      onboarded: false,
      settingsLoaded: false,
    });
  });

  it('applique les réglages stockés en base au store', async () => {
    const repository = createSettingsRepository(mockDb);
    repository.setMany({
      theme: 'dark',
      assistantTone: 'friendly',
      assistantVoice: 'fr-voice-1',
      profile: JSON.stringify({ civility: 'monsieur', firstName: 'Dylan' }),
      voiceEnabled: '0',
      speechRate: '1.3',
      wakeHour: '6',
      sleepHour: '23',
      defaultHour: '10',
      onboarded: '1',
    });

    await loadSettingsIntoStore();

    const state = useSettingsStore.getState();
    expect(state.theme).toBe('dark');
    expect(state.assistantTone).toBe('friendly');
    expect(state.assistantVoice).toBe('fr-voice-1');
    expect(state.profile).toEqual({ civility: 'monsieur', firstName: 'Dylan' });
    expect(state.voiceEnabled).toBe(false);
    expect(state.speechRate).toBe(1.3);
    expect(state.wakeHour).toBe(6);
    expect(state.sleepHour).toBe(23);
    expect(state.defaultHour).toBe(10);
    expect(state.onboarded).toBe(true);
    expect(state.settingsLoaded).toBe(true);
  });

  it('garde les valeurs par défaut quand la base est vide', async () => {
    await loadSettingsIntoStore();

    const state = useSettingsStore.getState();
    expect(state.theme).toBe('system');
    expect(state.profile).toEqual({ civility: 'none', firstName: '' });
    expect(state.voiceEnabled).toBe(true);
    expect(state.onboarded).toBe(false);
    expect(state.settingsLoaded).toBe(true);
  });

  it('ignore les valeurs corrompues sans planter', async () => {
    const repository = createSettingsRepository(mockDb);
    repository.setMany({
      theme: 'arc-en-ciel',
      profile: '{json cassé',
      speechRate: 'beaucoup',
      wakeHour: '999',
    });

    await loadSettingsIntoStore();

    const state = useSettingsStore.getState();
    expect(state.theme).toBe('system');
    expect(state.profile).toEqual({ civility: 'none', firstName: '' });
    expect(state.speechRate).toBe(1);
    // L'heure invalide est bornée plutôt qu'ignorée : 999 devient 23.
    expect(state.wakeHour).toBe(23);
  });

  it('persiste en base chaque réglage modifié après le chargement', async () => {
    await loadSettingsIntoStore();

    useSettingsStore.getState().setTheme('dark');
    useSettingsStore.getState().setDefaultHour(8);
    useSettingsStore.getState().setAssistantTone('direct');
    useSettingsStore.getState().setAssistantVoice('fr-voice-2');

    const repository = createSettingsRepository(mockDb);
    expect(repository.get('theme')).toBe('dark');
    expect(repository.get('defaultHour')).toBe('8');
    expect(repository.get('assistantTone')).toBe('direct');
    expect(repository.get('assistantVoice')).toBe('fr-voice-2');
  });
});
