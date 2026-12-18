import { fireEvent, render } from '@testing-library/react-native';

import OnboardingScreen from '../../app/onboarding/index';
import { useSettingsStore } from '@/store/settingsStore';

/**
 * Tests de l'onboarding (étapes 1 et 2) : saisie du prénom, choix de la
 * civilité, exemple de message vocal mis à jour, horaires, navigation vers
 * l'écran des permissions. Le routeur est simulé.
 */

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingsStore.setState({
      profile: { civility: 'none', firstName: '' },
      wakeHour: 7,
      sleepHour: 22,
      defaultHour: 9,
    });
  });

  it('affiche l\u2019étape 1 et sauvegarde le prénom au fil de la saisie', () => {
    const { getByLabelText } = render(<OnboardingScreen />);

    fireEvent.changeText(getByLabelText('Prénom'), 'Dylan');

    expect(useSettingsStore.getState().profile.firstName).toBe('Dylan');
  });

  it('sauvegarde la civilité choisie', () => {
    const { getByText } = render(<OnboardingScreen />);

    fireEvent.press(getByText('Monsieur'));

    expect(useSettingsStore.getState().profile.civility).toBe('monsieur');
  });

  it('passe à l\u2019étape des horaires puis vers les permissions', () => {
    const { getByText, getByLabelText } = render(<OnboardingScreen />);

    fireEvent.press(getByText('Continuer'));
    expect(getByText('Heure de réveil')).toBeTruthy();

    fireEvent.press(getByLabelText('Passer aux permissions'));
    expect(mockPush).toHaveBeenCalledWith('/onboarding/permissions');
  });

  it('modifie l\u2019heure de réveil avec les boutons plus et moins', () => {
    const { getByText, getByLabelText } = render(<OnboardingScreen />);

    fireEvent.press(getByText('Continuer'));

    fireEvent.press(getByLabelText('Heure de réveil : plus d\u2019une heure'));
    expect(useSettingsStore.getState().wakeHour).toBe(8);

    fireEvent.press(getByLabelText('Heure de réveil : moins d\u2019une heure'));
    expect(useSettingsStore.getState().wakeHour).toBe(7);
  });

  it('affiche l\u2019exemple vocal avec le prénom saisi', () => {
    const { getByText, getByLabelText } = render(<OnboardingScreen />);

    fireEvent.changeText(getByLabelText('Prénom'), 'Dylan');
    fireEvent.press(getByLabelText('Monsieur'));

    expect(getByText('L\u2019alarme dira par exemple : « Monsieur Dylan, vous avez : appeler le fournisseur ».')).toBeTruthy();
  });
});
