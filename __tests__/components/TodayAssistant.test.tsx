import { fireEvent, render } from '@testing-library/react-native';
import type { Reminder } from '@/domain/types';
import { useSettingsStore } from '@/store/settingsStore';
import TodayScreen from '../../app/(tabs)/today';

const mockPush = jest.fn();
let mockReminders: Reminder[] = [];
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/hooks/useReminders', () => ({
  useReminders: () => ({ reminders: mockReminders, categoriesById: new Map(), loading: false,
    pendingUndo: null, complete: jest.fn(), remove: jest.fn(), undo: jest.fn(), dismissUndo: jest.fn() }),
}));
jest.mock('@/components/ReminderSectionList', () => ({ ReminderSectionList: ({ header }: { header: React.ReactNode }) => header }));
jest.mock('@/components/UndoSnackbar', () => ({ UndoSnackbar: () => null }));

function makeReminder(id: string, dueAt: number): Reminder {
  return { id, title: id, notes: null, dueAt, hasTime: true, recurrence: 'none', weekday: null,
    priority: 'normal', categoryId: null, status: 'active', notificationIds: [], createdAt: 0,
    updatedAt: 0, completedAt: null };
}

describe('accueil Mr Robot', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 6, 20, 9, 0));
    mockPush.mockClear();
    useSettingsStore.setState({ profile: { civility: 'none', firstName: 'Elliot' }, assistantTone: 'calm', settingsLoaded: false });
  });
  afterEach(() => jest.useRealTimers());

  it('affiche un accueil et propose de revoir un conflit et un rappel en attente', () => {
    const now = Date.now();
    mockReminders = [makeReminder('Dentiste', now + 3600_000), makeReminder('Réunion', now + 3600_000), makeReminder('Appel', now - 3600_000)];
    const screen = render(<TodayScreen />);
    expect(screen.getByText(/Bonjour Elliot. Tu as 3 tâches/)).toBeTruthy();
    fireEvent.press(screen.getByText(/2 tâches commencent à 10:00/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/assistant', params: { postpone: 'Dentiste' } });
    fireEvent.press(screen.getByText('Voir un autre conseil'));
    fireEvent.press(screen.getByText(/« Appel » est encore en attente/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/assistant', params: { postpone: 'Appel' } });
    fireEvent.press(screen.getByLabelText('Parler à Mr Robot'));
    expect(mockPush).toHaveBeenCalledWith('/assistant');
  });
});
