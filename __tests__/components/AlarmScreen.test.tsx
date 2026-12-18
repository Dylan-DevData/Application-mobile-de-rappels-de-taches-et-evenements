import { fireEvent, render, waitFor } from '@testing-library/react-native';

import AlarmScreen from '../../app/alarm/[id]';
import type { Reminder } from '@/domain/types';
import { useSettingsStore } from '@/store/settingsStore';

import * as Speech from 'expo-speech';

/**
 * Tests de l'écran d'alarme : lecture vocale au chargement, gros boutons
 * Terminé / Reporter (10 min, 1 h, demain), Répéter la lecture, et état
 * « rappel introuvable ». Le service et la navigation sont simulés.
 */

/** Fabrique un rappel de test actif, dû dans le futur. */
function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'r1',
    title: 'Appeler le fournisseur',
    notes: null,
    dueAt: new Date(2024, 0, 15, 8, 0).getTime(),
    hasTime: true,
    recurrence: 'none',
    weekday: null,
    priority: 'normal',
    categoryId: null,
    status: 'active',
    notificationIds: [],
    createdAt: 0,
    updatedAt: 0,
    completedAt: null,
    ...overrides,
  };
}

/** Service simulé : seul getReminder / completeReminder / snoozeReminder sont utilisés. */
const mockService = {
  getReminder: jest.fn<Reminder | null, [string]>(),
  completeReminder: jest.fn<Promise<Reminder | null>, [string]>(),
  snoozeReminder: jest.fn<Promise<Reminder | null>, [string, number]>(),
};

/** Routeur simulé pour vérifier la sortie de l'écran d'alarme. */
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'r1' }),
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
}));

jest.mock('@/hooks/useNotificationResponses', () => ({
  useAppReminderService: () => mockService,
  useNotificationResponses: () => undefined,
}));

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

describe('AlarmScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingsStore.setState({
      profile: { civility: 'monsieur', firstName: 'Dylan' },
      voiceEnabled: true,
      speechRate: 1,
      fullScreenAlarm: false,
    });
    mockService.completeReminder.mockResolvedValue(null);
    mockService.snoozeReminder.mockResolvedValue(null);
  });

  it('affiche le titre et lit le message au chargement', () => {
    mockService.getReminder.mockReturnValueOnce(makeReminder());

    const { getByText } = render(<AlarmScreen />);

    expect(getByText('Appeler le fournisseur')).toBeTruthy();
    expect(Speech.speak).toHaveBeenCalledWith(
      'Monsieur Dylan, vous avez : Appeler le fournisseur',
      expect.objectContaining({ language: 'fr-FR', rate: 1 }),
    );
  });

  it('ne parle pas quand la voix est désactivée', () => {
    useSettingsStore.setState({ voiceEnabled: false });
    mockService.getReminder.mockReturnValueOnce(makeReminder());

    render(<AlarmScreen />);

    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it('ne double pas la voix quand le mode plein écran utilise le réveil natif', () => {
    useSettingsStore.setState({ fullScreenAlarm: true });
    mockService.getReminder.mockReturnValueOnce(makeReminder());

    render(<AlarmScreen />);

    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it('termine le rappel puis quitte l\u2019écran', async () => {
    mockService.getReminder.mockReturnValueOnce(makeReminder());

    const { getByLabelText } = render(<AlarmScreen />);
    fireEvent.press(getByLabelText('Terminé'));

    await waitFor(() => {
      expect(mockService.completeReminder).toHaveBeenCalledWith('r1');
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/today');
    });
  });

  it('reporte de 10 minutes, 1 heure ou demain selon le bouton', async () => {
    // Un rendu frais par option : en conditions réelles, l'écran se ferme
    // après la première action (les appuis suivants sont ignorés).
    const cases: [string, number][] = [
      ['Reporter 10 min', 10],
      ['Reporter 1 h', 60],
      ['Reporter Demain', 24 * 60],
    ];
    for (const [label, minutes] of cases) {
      mockService.getReminder.mockReturnValueOnce(makeReminder());
      const { getByLabelText } = render(<AlarmScreen />);

      fireEvent.press(getByLabelText(label));
      await waitFor(() => {
        expect(mockService.snoozeReminder).toHaveBeenCalledWith('r1', minutes);
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/today');
      });
    }
  });

  it('relit le message avec « Répéter la lecture »', () => {
    mockService.getReminder.mockReturnValueOnce(makeReminder());

    const { getByLabelText } = render(<AlarmScreen />);
    fireEvent.press(getByLabelText('Répéter la lecture'));

    // Deux appels : la lecture initiale puis la répétition.
    expect(Speech.speak).toHaveBeenCalledTimes(2);
  });

  it('affiche un état clair quand le rappel est introuvable', () => {
    mockService.getReminder.mockReturnValueOnce(null);

    const { getByText, queryByText } = render(<AlarmScreen />);

    expect(getByText('Ce rappel n’existe pas ou a déjà été traité.')).toBeTruthy();
    expect(queryByText('Terminé')).toBeNull();
    expect(Speech.speak).not.toHaveBeenCalled();
  });
});
