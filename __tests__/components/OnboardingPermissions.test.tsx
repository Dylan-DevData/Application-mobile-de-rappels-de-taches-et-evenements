import { fireEvent, render } from '@testing-library/react-native';

import OnboardingPermissionsScreen from '../../app/onboarding/permissions';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import * as Notifications from 'expo-notifications';
import { useSettingsStore } from '@/store/settingsStore';

/**
 * Tests de l'étape permissions de l'onboarding : demande des permissions
 * notifications et micro avec retours d'état, clôture de l'onboarding.
 * Les modules natifs sont simulés (mocks créés dans les factories Jest).
 */

const mockReplace = jest.fn();
const mockRequestNotificationPermissions = Notifications.requestPermissionsAsync as jest.Mock;
const mockRequestMicroPermissions = ExpoSpeechRecognitionModule.requestPermissionsAsync as jest.Mock;

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
}));

jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(),
}));

jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: jest.fn(),
  },
}));

describe('OnboardingPermissionsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingsStore.setState({ onboarded: false });
  });

  it('marque l\u2019onboarding terminé et entre dans l\u2019application', () => {
    const { getByLabelText } = render(<OnboardingPermissionsScreen />);

    fireEvent.press(getByLabelText('Terminer'));

    expect(useSettingsStore.getState().onboarded).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/today');
  });

  it('demande les permissions notifications et affiche le succès', async () => {
    mockRequestNotificationPermissions.mockResolvedValueOnce({ granted: true });

    const { getByLabelText, findByText } = render(<OnboardingPermissionsScreen />);

    fireEvent.press(getByLabelText('Autoriser les notifications'));

    expect(await findByText('Notifications autorisées')).toBeTruthy();
    expect(mockRequestNotificationPermissions).toHaveBeenCalledTimes(1);
  });

  it('affiche un message clair quand les notifications sont refusées', async () => {
    mockRequestNotificationPermissions.mockResolvedValueOnce({ granted: false });

    const { getByLabelText, findByText } = render(<OnboardingPermissionsScreen />);

    fireEvent.press(getByLabelText('Autoriser les notifications'));

    expect(
      await findByText(
        'Notifications refusées. Vous pourrez les activer plus tard dans les réglages du téléphone.',
      ),
    ).toBeTruthy();
  });

  it('demande la permission micro avec retour d\u2019état', async () => {
    mockRequestMicroPermissions.mockResolvedValueOnce({ granted: true });

    const { getByLabelText, findByText } = render(<OnboardingPermissionsScreen />);

    fireEvent.press(getByLabelText('Autoriser le micro'));

    expect(await findByText('Micro autorisé')).toBeTruthy();
  });

  it('explique la limite de la voix avant la fin', () => {
    const { getByText } = render(<OnboardingPermissionsScreen />);

    expect(getByText(/la voix est lue en même temps que la notification/i)).toBeTruthy();
  });
});
