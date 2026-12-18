import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { Reminder } from '@/domain/types';
import AssistantScreen from '../../app/assistant';
import { speakAlarmMessage } from '@/services/speechService';

const mockPush = jest.fn();
const mockListActive = jest.fn();
const mockGetReminder = jest.fn();
const mockUpdateReminder = jest.fn();
const mockSaveMemory = jest.fn();
const mockReadMemories = jest.fn();
let mockFinalTranscript: (text: string) => void;
let mockParams: { postpone?: string } = {};

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => mockParams }));
jest.mock('@/hooks/useNotificationResponses', () => ({
  useAppReminderService: () => ({ listActive: mockListActive, getReminder: mockGetReminder, updateReminder: mockUpdateReminder }),
}));
jest.mock('@/hooks/useVoiceInput', () => ({
  useVoiceInput: ({ onFinalTranscript }: { onFinalTranscript: (text: string) => void }) => {
    mockFinalTranscript = onFinalTranscript;
    return { listening: false, transcript: '', error: null, start: jest.fn(), stop: jest.fn() };
  },
}));
jest.mock('@/services/speechService', () => ({ speakAlarmMessage: jest.fn(), stopSpeaking: jest.fn() }));
jest.mock('@/services/dailyDataService', () => ({
  getDailyDataService: async () => ({ saveMemory: mockSaveMemory, read: () => ({ memories: mockReadMemories() }) }),
}));

function reminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: '1', title: 'Appeler Paul', notes: null, dueAt: Date.now(), hasTime: true,
    recurrence: 'none', weekday: null, priority: 'normal', categoryId: null,
    status: 'active', notificationIds: ['notif'], createdAt: 1, updatedAt: 1, completedAt: null,
    ...overrides,
  };
}

describe('Mr Robot', () => {
  beforeEach(() => { jest.clearAllMocks(); mockParams = {}; mockListActive.mockReturnValue([]); });

  it('lit les tâches du jour et exclut celles de demain', () => {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    mockListActive.mockReturnValue([reminder(), reminder({ id: '2', title: 'Demain', dueAt: tomorrow.getTime() })]);
    const screen = render(<AssistantScreen />);
    act(() => mockFinalTranscript('Mes tâches du jour'));
    expect(screen.getByText(/Voici tes tâches du jour : Appeler Paul/)).toBeTruthy();
    expect(speakAlarmMessage).toHaveBeenCalledWith(expect.not.stringContaining('Demain'), expect.anything());
  });

  it('conserve les messages échangés au fil de la conversation', () => {
    const screen = render(<AssistantScreen />);
    act(() => mockFinalTranscript('Mes tâches du jour'));
    act(() => mockFinalTranscript('Une demande inconnue'));
    expect(screen.getByText('Mes tâches du jour')).toBeTruthy();
    expect(screen.getByText('Tu n’as aucune tâche prévue aujourd’hui.')).toBeTruthy();
    expect(screen.getByText('Une demande inconnue')).toBeTruthy();
    expect(screen.getByText(/Je ne connais pas encore cette commande/)).toBeTruthy();
  });

  it('inclut une tâche quotidienne dont la date initiale est passée', () => {
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
    mockListActive.mockReturnValue([reminder({ title: 'Médicament', recurrence: 'daily', dueAt: yesterday.getTime() })]);
    const screen = render(<AssistantScreen />);
    act(() => mockFinalTranscript('Mes tâches du jour'));
    expect(screen.getByText(/Voici tes tâches du jour : Médicament/)).toBeTruthy();
  });

  it('ouvre la création avec la demande dictée, sans enregistrer', () => {
    render(<AssistantScreen />);
    act(() => mockFinalTranscript('Crée un rappel : appeler Paul demain à 10h'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/reminder/new', params: { text: 'appeler Paul demain à 10h' } });
    expect(mockUpdateReminder).not.toHaveBeenCalled();
  });

  it('ne reporte qu’après sélection et confirmation', async () => {
    const task = reminder();
    mockListActive.mockReturnValue([task]);
    mockGetReminder.mockReturnValue(task);
    mockUpdateReminder.mockResolvedValue(task);
    const screen = render(<AssistantScreen />);
    fireEvent.changeText(screen.getByLabelText('Votre demande à Mr Robot'), 'Reporte une tâche');
    fireEvent.press(screen.getByLabelText('Envoyer'));
    fireEvent.press(screen.getByLabelText('Choisir Appeler Paul'));
    expect(mockUpdateReminder).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Confirmer le report'));
    await waitFor(() => expect(mockUpdateReminder).toHaveBeenCalledTimes(1));
    const updated = mockUpdateReminder.mock.calls[0]?.[0] as Reminder;
    const expected = new Date(); expected.setDate(expected.getDate() + 1);
    expect(new Date(updated.dueAt!).toDateString()).toBe(expected.toDateString());
    expect(new Date(updated.dueAt!).getHours()).toBe(new Date(task.dueAt!).getHours());
  });

  it('ne modifie pas une tâche changée après sa sélection', () => {
    const task = reminder();
    mockListActive.mockReturnValue([task]);
    mockGetReminder.mockReturnValue({ ...task, status: 'done' });
    const screen = render(<AssistantScreen />);
    act(() => mockFinalTranscript('Reporte une tâche'));
    fireEvent.press(screen.getByLabelText('Choisir Appeler Paul'));
    fireEvent.press(screen.getByLabelText('Confirmer le report'));
    expect(mockUpdateReminder).not.toHaveBeenCalled();
    expect(screen.getByText(/Cette tâche a changé/)).toBeTruthy();
  });

  it('propose la tâche nommée et attend un oui vocal avant de la modifier', async () => {
    const task = reminder({ title: 'Rendez-vous dentiste' });
    mockListActive.mockReturnValue([task]);
    mockGetReminder.mockReturnValue(task);
    mockUpdateReminder.mockResolvedValue(task);
    const screen = render(<AssistantScreen />);
    act(() => mockFinalTranscript('Mr Robot, reporte mon rendez-vous à demain'));
    expect(screen.getByText(/Reporter « Rendez-vous dentiste »/)).toBeTruthy();
    expect(mockUpdateReminder).not.toHaveBeenCalled();
    act(() => mockFinalTranscript('oui'));
    await waitFor(() => expect(mockUpdateReminder).toHaveBeenCalledTimes(1));
  });

  it('propose la tâche en retard depuis l’accueil sans la modifier', () => {
    const task = reminder();
    mockParams = { postpone: task.id };
    mockGetReminder.mockReturnValue(task);
    const screen = render(<AssistantScreen />);
    expect(screen.getByText(/Reporter « Appeler Paul »/)).toBeTruthy();
    expect(mockUpdateReminder).not.toHaveBeenCalled();
    act(() => mockFinalTranscript('non'));
    expect(mockUpdateReminder).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Confirmer le report')).toBeNull();
  });

  it('demande confirmation avant de mémoriser puis retrouve la note', async () => {
    mockReadMemories.mockReturnValue([{ subject: 'mon numéro de client', detail: 'dans le tiroir' }]);
    const screen = render(<AssistantScreen />);
    act(() => mockFinalTranscript('Retiens que mon numéro de client est dans le tiroir'));
    expect(screen.getByLabelText('Confirmer la note')).toBeTruthy();
    expect(mockSaveMemory).not.toHaveBeenCalled();
    act(() => mockFinalTranscript('oui'));
    await waitFor(() => expect(mockSaveMemory).toHaveBeenCalledWith('mon numéro de client', 'dans le tiroir'));
    act(() => mockFinalTranscript('Où est mon numéro de client ?'));
    await waitFor(() => expect(screen.getByText('mon numéro de client est dans le tiroir.')).toBeTruthy());
  });

  it('demande de choisir lorsque plusieurs tâches portent le même nom', () => {
    mockListActive.mockReturnValue([
      reminder({ id: '1', title: 'Rendez-vous dentiste' }),
      reminder({ id: '2', title: 'Rendez-vous médecin' }),
    ]);
    const screen = render(<AssistantScreen />);
    act(() => mockFinalTranscript('Mr Robot, reporte mon rendez-vous à demain'));
    expect(screen.getByText(/plusieurs tâches/)).toBeTruthy();
    expect(screen.getByLabelText('Choisir Rendez-vous dentiste')).toBeTruthy();
    expect(screen.getByLabelText('Choisir Rendez-vous médecin')).toBeTruthy();
    expect(screen.queryByLabelText('Confirmer le report')).toBeNull();
    expect(mockUpdateReminder).not.toHaveBeenCalled();
  });
});
