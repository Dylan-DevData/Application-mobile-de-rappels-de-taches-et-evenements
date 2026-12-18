import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { createTestDatabase } from '../helpers/testDb';
import { createDailyDataService } from '@/services/dailyDataService';
import { scheduleFocus, syncRoutineNotifications } from '@/services/dailyNotificationService';
import DailyScreen from '../../app/daily';
import { Alert } from 'react-native';
import type { Reminder } from '@/domain/types';

let mockDaily: ReturnType<typeof createDailyDataService>;
const mockSyncFollowUps = jest.fn(async () => undefined);
const mockUpdateReminder = jest.fn(async (reminder: Reminder) => reminder);
let mockActive: Reminder[] = [];
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@/hooks/useNotificationResponses', () => ({
  useAppReminderService: () => ({ listActive: () => mockActive, syncFollowUps: mockSyncFollowUps,
    getReminder: (id: string) => mockActive.find((item) => item.id === id), updateReminder: mockUpdateReminder }),
}));
jest.mock('@/services/dailyDataService', () => {
  const actual = jest.requireActual('@/services/dailyDataService');
  return { ...actual, getDailyDataService: async () => mockDaily };
});
jest.mock('@/services/dailyNotificationService', () => ({
  requestDailyNotifications: jest.fn(async () => true), scheduleFocus: jest.fn(async () => undefined),
  cancelFocus: jest.fn(async () => undefined), syncRoutineNotifications: jest.fn(async () => undefined),
}));
jest.mock('@/services/placeReminderService', () => ({ findPlace: jest.fn(), addPlaceReminder: jest.fn(), removePlaceReminder: jest.fn(), reconcilePlaceReminders: jest.fn(async () => true) }));
jest.mock('@/services/speechService', () => ({ speakAlarmMessage: jest.fn() }));

describe('Mon quotidien', () => {
  beforeEach(() => { jest.clearAllMocks(); mockActive = []; mockDaily = createDailyDataService(createTestDatabase()); });
  it('ajoute une habitude et coche sa réalisation', async () => {
    const screen = render(<DailyScreen />);
    await waitFor(() => expect(screen.getByLabelText('Habitudes')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Habitudes'));
    fireEvent.changeText(screen.getByLabelText('Nouvelle habitude'), 'Lire');
    fireEvent.press(screen.getByLabelText('Ajouter une habitude'));
    expect(screen.getByText(/Lire · 0 jour/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Fait aujourd’hui'));
    expect(screen.getByText(/Lire · 1 jour/)).toBeTruthy();
  });
  it('prépare des étapes modifiables et les enregistre après confirmation', async () => {
    const screen = render(<DailyScreen />);
    await waitFor(() => expect(screen.getByLabelText('Mes projets')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Mes projets'));
    fireEvent.changeText(screen.getByLabelText('Grande tâche ou projet'), 'Voyage');
    fireEvent.press(screen.getByLabelText('Proposer des étapes'));
    expect(mockDaily.read().projects).toHaveLength(0);
    fireEvent.changeText(screen.getByLabelText('Étapes du projet'), 'Passeport\nBillet');
    fireEvent.press(screen.getByLabelText('Enregistrer le projet'));
    expect(mockDaily.read().projects[0]?.steps.map((step) => step.title)).toEqual(['Passeport', 'Billet']);
  });
  it('programme une séance de concentration et conserve son heure de fin', async () => {
    const screen = render(<DailyScreen />);
    await waitFor(() => expect(screen.getByLabelText('Concentration')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Concentration'));
    fireEvent.changeText(screen.getByLabelText('Durée en minutes'), '45');
    fireEvent.press(screen.getByLabelText('Commencer la concentration'));
    await waitFor(() => expect(scheduleFocus).toHaveBeenCalledTimes(1));
    expect(mockDaily.read().focus?.endAt).toBeGreaterThan(Date.now());
  });
  it('enregistre les bilans et synchronise les relances', async () => {
    const screen = render(<DailyScreen />);
    await waitFor(() => expect(screen.getByLabelText('Mes rappels quotidiens')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Mes rappels quotidiens'));
    fireEvent(screen.getByLabelText('Résumé du matin'), 'valueChange', true);
    fireEvent.press(screen.getByLabelText('2 relances'));
    fireEvent.press(screen.getByLabelText('Enregistrer mes rappels quotidiens'));
    await waitFor(() => expect(mockSyncFollowUps).toHaveBeenCalled());
    expect(syncRoutineNotifications).toHaveBeenCalledWith(expect.objectContaining({ morningEnabled: true, followUpCount: 2 }));
    expect(mockDaily.read().routines.followUpCount).toBe(2);
  });
  it('attend une confirmation avant de reporter les tâches du bilan', async () => {
    const task = { id: 'a', title: 'Appeler', status: 'active', dueAt: Date.now() - 60_000, recurrence: 'none',
      updatedAt: 1, createdAt: 1, notes: null, hasTime: true, weekday: null, priority: 'normal', categoryId: null,
      notificationIds: [], completedAt: null } as Reminder;
    mockActive = [task];
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const screen = render(<DailyScreen />);
    await waitFor(() => expect(screen.getByLabelText('Proposer le report à demain')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Proposer le report à demain'));
    expect(mockUpdateReminder).not.toHaveBeenCalled();
    alert.mock.calls[0]?.[2]?.find((item) => item.text === 'Confirmer')?.onPress?.();
    await waitFor(() => expect(mockUpdateReminder).toHaveBeenCalledTimes(1));
    alert.mockRestore();
  });
});
