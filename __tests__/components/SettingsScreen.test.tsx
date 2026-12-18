import { fireEvent, render, waitFor } from '@testing-library/react-native';

import SettingsScreen from '../../app/(tabs)/settings';
import { Alert } from 'react-native';
import { startActivityAsync } from 'expo-intent-launcher';
import {
  exportAllData,
  importFromPicker,
  InvalidImportError,
} from '@/services/exportService';
import { registerSettingsPersister, useSettingsStore } from '@/store/settingsStore';
import { getReminderService } from '@/services/reminderService';
import * as Speech from 'expo-speech';

/**
 * Tests de l'écran Réglages complet : sections affichées, édition du profil
 * (prénom, civilité), horaires, thème, voix, et export / import / batterie.
 * Les services de fichiers et d'intents natifs sont simulés (mocks créés
 * dans les factories Jest, récupérés via les imports).
 */

const mockExportAllData = exportAllData as jest.Mock;
const mockImportFromPicker = importFromPicker as jest.Mock;
const mockStartActivityAsync = startActivityAsync as jest.Mock;
const alertSpy = jest.spyOn(Alert, 'alert');

jest.mock('@/services/exportService', () => ({
  exportAllData: jest.fn(),
  importFromPicker: jest.fn(),
  InvalidImportError: class InvalidImportError extends Error {},
}));

jest.mock('expo-intent-launcher', () => ({
  ActivityAction: { IGNORE_BATTERY_OPTIMIZATION_SETTINGS: 'ignore' },
  startActivityAsync: jest.fn(),
}));

jest.mock('@/services/reminderService', () => ({
  getReminderService: jest.fn(),
}));

jest.mock('expo-speech', () => ({
  speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn(),
}));

describe('SettingsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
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
    });
  });

  it('affiche toutes les sections de réglages', () => {
    const { getByText } = render(<SettingsScreen />);

    expect(getByText('Profil')).toBeTruthy();
    expect(getByText('Horaires')).toBeTruthy();
    expect(getByText('Thème')).toBeTruthy();
    expect(getByText('Voix')).toBeTruthy();
    expect(getByText('Données')).toBeTruthy();
    expect(getByText('Batterie (Android)')).toBeTruthy();
  });

  it('garde les réglages regroupés et permet de les ouvrir puis les refermer', () => {
    const screen = render(<SettingsScreen />);
    expect(screen.queryByLabelText('Prénom')).toBeNull();
    fireEvent.press(screen.getByLabelText('Profil'));
    expect(screen.getByLabelText('Prénom')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Profil'));
    expect(screen.queryByLabelText('Prénom')).toBeNull();
  });

  it('sauvegarde le prénom et la civilité modifiés', () => {
    const { getByLabelText, getByText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Profil'));
    fireEvent.changeText(getByLabelText('Prénom'), 'Dylan');
    fireEvent.press(getByText('Monsieur'));

    expect(useSettingsStore.getState().profile).toEqual({
      civility: 'monsieur',
      firstName: 'Dylan',
    });
  });

  it('sauvegarde l\u2019heure par défaut modifiée', () => {
    const { getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Horaires'));
    fireEvent.press(getByLabelText('Heure par défaut des rappels : plus d\u2019une heure'));

    expect(useSettingsStore.getState().defaultHour).toBe(10);
  });

  it('change le thème immédiatement', () => {
    const { getByText, getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Thème'));
    fireEvent.press(getByText('Sombre'));

    expect(useSettingsStore.getState().theme).toBe('dark');
  });

  it('bascule la vitesse de la voix', () => {
    const { getByText, getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Voix'));
    fireEvent.press(getByText('Rapide'));

    expect(useSettingsStore.getState().speechRate).toBe(1.3);
  });

  it('permet de choisir le ton et une voix française installée', async () => {
    (Speech.getAvailableVoicesAsync as jest.Mock).mockResolvedValue([
      { identifier: 'fr-1', name: 'Voix française', language: 'fr-FR' },
      { identifier: 'en-1', name: 'English voice', language: 'en-US' },
    ]);
    const screen = render(<SettingsScreen />);
    fireEvent.press(screen.getByLabelText('Personnalité de Mr Robot'));
    fireEvent.press(screen.getByLabelText('Amical'));
    expect(useSettingsStore.getState().assistantTone).toBe('friendly');
    fireEvent.press(screen.getByLabelText('Choisir la voix de Mr Robot'));
    await waitFor(() => expect(screen.getByLabelText('Voix française')).toBeTruthy());
    expect(screen.queryByLabelText('English voice')).toBeNull();
    fireEvent.press(screen.getByLabelText('Voix française'));
    expect(useSettingsStore.getState().assistantVoice).toBe('fr-1');
    fireEvent.press(screen.getByLabelText('Écouter Mr Robot'));
    expect(Speech.speak).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ voice: 'fr-1' }));
  });

  it('synchronise les rappels quand la voix est activée ou désactivée', async () => {
    const syncVoiceAlarms = jest.fn();
    (getReminderService as jest.Mock).mockResolvedValue({ syncVoiceAlarms });
    const { getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Voix'));
    fireEvent(getByLabelText('Lire les rappels à voix haute'), 'valueChange', false);
    await waitFor(() => expect(syncVoiceAlarms).toHaveBeenCalledWith(false));
    fireEvent(getByLabelText('Lire les rappels à voix haute'), 'valueChange', true);
    await waitFor(() => expect(syncVoiceAlarms).toHaveBeenCalledWith(true));
  });

  it('exporte les données et affiche le nom du fichier', async () => {
    mockExportAllData.mockResolvedValueOnce('rappels-export-2024-01-15.json');
    const { getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Données'));
    fireEvent.press(getByLabelText('Exporter mes données'));

    await Promise.resolve();
    expect(mockExportAllData).toHaveBeenCalledTimes(1);
    expect(alertSpy).toHaveBeenCalledWith(
      'Exporter mes données',
      'rappels-export-2024-01-15.json',
    );
  });

  it('affiche le bilan après un import réussi', async () => {
    mockImportFromPicker.mockResolvedValueOnce({ reminders: 3, occurrences: 1, categories: 5 });
    const { getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Données'));
    fireEvent.press(getByLabelText('Importer une sauvegarde'));

    await Promise.resolve();
    expect(alertSpy).toHaveBeenCalledWith(
      'Importer une sauvegarde',
      'Sauvegarde importée : 3 rappels restaurés.',
    );
  });

  it('affiche une erreur claire pour un fichier invalide', async () => {
    mockImportFromPicker.mockRejectedValueOnce(new InvalidImportError('invalide'));
    const { getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Données'));
    fireEvent.press(getByLabelText('Importer une sauvegarde'));

    // La chaîne de promesses (then/catch/finally) demande plusieurs ticks.
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        'Importer une sauvegarde',
        'Ce fichier n\u2019est pas une sauvegarde valide de l\u2019application.',
      ),
    );
  });

  it('n\u2019affiche rien quand l\u2019import est annulé', async () => {
    mockImportFromPicker.mockRejectedValueOnce(new InvalidImportError('import-annule'));
    const { getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Données'));
    fireEvent.press(getByLabelText('Importer une sauvegarde'));

    // On laisse la chaîne de promesses se terminer avant de vérifier.
    await waitFor(() => expect(mockImportFromPicker).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('ouvre les réglages de batterie Android', () => {
    mockStartActivityAsync.mockResolvedValueOnce(undefined);
    const { getByLabelText } = render(<SettingsScreen />);

    fireEvent.press(getByLabelText('Batterie (Android)'));
    fireEvent.press(getByLabelText('Ouvrir les réglages de batterie'));

    expect(mockStartActivityAsync).toHaveBeenCalledWith('ignore');
  });
});
