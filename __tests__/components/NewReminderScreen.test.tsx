import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import type { Category, Reminder } from '@/domain/types';
import type { CreateReminderInput, ReminderService } from '@/services/reminderService';

import NewReminderScreen from '../../app/reminder/new';

/**
 * Tests de l'écran de création : saisie texte avec aperçu, confirmation,
 * permission micro refusée avec bascule vers le clavier.
 */

/** Service simulé. */
function createMockService(): jest.Mocked<
  Pick<ReminderService, 'createReminder' | 'listCategories'>
> {
  return {
    createReminder: jest.fn<Promise<Reminder>, [input: CreateReminderInput]>(async () => ({ id: 'new' }) as Reminder),
    listCategories: jest.fn<Category[], []>(() => [
      { id: 'cat-travail', name: 'Travail', color: '#4F80E1', icon: 'briefcase' },
    ]),
  };
}

let mockService: ReturnType<typeof createMockService>;
let mockParams: Record<string, string>;
const mockVoiceListeners = new Map<string, (event: unknown) => void>();

jest.mock('@/hooks/useNotificationResponses', () => ({
  useAppReminderService: () => mockService as unknown as ReminderService,
  useNotificationResponses: () => undefined,
}));

jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  },
  useSpeechRecognitionEvent: (name: string, listener: (event: unknown) => void) => {
    mockVoiceListeners.set(name, listener);
  },
}));

jest.mock('@react-native-community/datetimepicker', () => {
  const Picker = () => null;
  return Picker;
});

describe('NewReminderScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockService = createMockService();
    mockParams = {};
    mockVoiceListeners.clear();
  });

  it('analyse la phrase au clavier et affiche l\u2019aperçu', async () => {
    const { getByPlaceholderText, findByText } = render(<NewReminderScreen />);

    fireEvent.changeText(
      getByPlaceholderText(/lundi à 8h/),
      'je dois appeler maman demain à 18h',
    );

    expect(await findByText('Vérifiez et confirmez')).toBeTruthy();
  });

  it('préremplit un rappel proposé par Mr Robot sans le créer', async () => {
    mockParams = { text: 'appeler Paul demain à 10h' };
    const screen = render(<NewReminderScreen />);
    await waitFor(() => expect(screen.getByLabelText('Titre').props.value).toBe('Appeler Paul'));
    expect(mockService.createReminder).not.toHaveBeenCalled();
  });

  it('crée le rappel via le service à la confirmation', async () => {
    const { getByPlaceholderText, getByLabelText, findByText } = render(<NewReminderScreen />);

    fireEvent.changeText(
      getByPlaceholderText(/lundi à 8h/),
      'je dois appeler maman demain à 18h',
    );
    await findByText('Vérifiez et confirmez');
    fireEvent.press(getByLabelText('Créer le rappel'));

    await waitFor(() => {
      expect(mockService.createReminder).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Appeler maman',
          hasTime: true,
          recurrence: 'none',
        }),
      );
    });
    expect(mockService.createReminder.mock.calls[0]?.[0].dueAt).not.toBeNull();
  });

  it('crée plusieurs rappels distincts après vérification', async () => {
    const { getByPlaceholderText, getByLabelText, getAllByLabelText } = render(<NewReminderScreen />);
    fireEvent.changeText(
      getByPlaceholderText(/lundi à 8h/),
      'Appeler Paul demain à 10h\nAcheter du pain demain à 17h',
    );
    expect(getAllByLabelText('Titre')).toHaveLength(2);
    fireEvent.changeText(getAllByLabelText('Titre')[1]!, 'Acheter du pain complet');
    fireEvent.press(getByLabelText('Créer les 2 rappels'));
    await waitFor(() => expect(mockService.createReminder).toHaveBeenCalledTimes(2));
    expect(mockService.createReminder.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ title: 'Appeler Paul', hasTime: true }));
    expect(mockService.createReminder.mock.calls[1]?.[0]).toEqual(expect.objectContaining({ title: 'Acheter du pain complet', hasTime: true }));
    expect(mockService.createReminder.mock.calls[0]?.[0].dueAt).not.toEqual(mockService.createReminder.mock.calls[1]?.[0].dueAt);
  });

  it('sépare « puis » et permet de retirer un rappel avant confirmation', async () => {
    const { getByPlaceholderText, getByLabelText } = render(<NewReminderScreen />);
    fireEvent.changeText(getByPlaceholderText(/lundi à 8h/), 'Appeler Paul demain puis acheter du pain demain');
    fireEvent.press(getByLabelText('Retirer le rappel 1'));
    fireEvent.press(getByLabelText('Créer le rappel'));
    await waitFor(() => expect(mockService.createReminder).toHaveBeenCalledTimes(1));
    expect(mockService.createReminder.mock.calls[0]?.[0].title).toBe('Acheter du pain');
  });

  it('prépare plusieurs rappels dictés, puis les crée après confirmation', async () => {
    mockParams = { mode: 'voice' };
    const { getByLabelText, getAllByLabelText } = render(<NewReminderScreen />);
    await act(async () => { fireEvent.press(getByLabelText('Appuyer pour parler')); });
    act(() => {
      mockVoiceListeners.get('result')?.({ results: [{ transcript: 'Appeler Paul demain à 10h' }], isFinal: true });
      mockVoiceListeners.get('result')?.({ results: [{ transcript: 'puis acheter du pain demain à 17h' }], isFinal: true });
      mockVoiceListeners.get('end')?.(null);
    });
    expect(getAllByLabelText('Titre')).toHaveLength(2);
    fireEvent.press(getByLabelText('Créer les 2 rappels'));
    await waitFor(() => expect(mockService.createReminder).toHaveBeenCalledTimes(2));
    expect(mockService.createReminder.mock.calls.map(([input]) => input.title)).toEqual(['Appeler Paul', 'Acheter du pain']);
  });

  it('ne sépare pas une tâche contenant « et » ou une virgule', () => {
    const { getByPlaceholderText, getAllByLabelText } = render(<NewReminderScreen />);
    fireEvent.changeText(getByPlaceholderText(/lundi à 8h/), 'Acheter du pain, du lait et des œufs demain');
    expect(getAllByLabelText('Titre')).toHaveLength(1);
  });

  it('empêche une nouvelle confirmation après un échec partiel', async () => {
    mockService.createReminder.mockRejectedValueOnce(new Error('échec'));
    const { getByPlaceholderText, getByLabelText } = render(<NewReminderScreen />);
    fireEvent.changeText(getByPlaceholderText(/lundi à 8h/), 'Appeler Paul demain ; acheter du pain demain');
    fireEvent.press(getByLabelText('Créer les 2 rappels'));
    await waitFor(() => expect(getByLabelText('Créer les 2 rappels').props.accessibilityState?.disabled).toBe(true));
    fireEvent.press(getByLabelText('Créer les 2 rappels'));
    expect(mockService.createReminder).toHaveBeenCalledTimes(1);
  });

  it('n\u2019affiche pas d\u2019aperçu tant que la saisie est vide', () => {
    const { queryByText } = render(<NewReminderScreen />);

    expect(queryByText('Vérifiez et confirmez')).toBeNull();
  });

  it('s\u2019ouvre en mode vocal quand le FAB le demande', () => {
    mockParams = { mode: 'voice' };
    const { getByLabelText } = render(<NewReminderScreen />);

    expect(getByLabelText('Appuyer pour parler')).toBeTruthy();
  });

  it('propose le clavier et les réglages quand le micro est refusé', async () => {
    mockParams = { mode: 'voice' };
    const { ExpoSpeechRecognitionModule } = jest.requireMock('expo-speech-recognition') as {
      ExpoSpeechRecognitionModule: { requestPermissionsAsync: jest.Mock };
    };
    ExpoSpeechRecognitionModule.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });

    const { getByLabelText, findByText } = render(<NewReminderScreen />);
    fireEvent.press(getByLabelText('Appuyer pour parler'));

    expect(await findByText(/micro est désactivé/)).toBeTruthy();
    expect(getByLabelText('Ouvrir les réglages')).toBeTruthy();
    expect(getByLabelText('Écrire au clavier')).toBeTruthy();
  });
});
