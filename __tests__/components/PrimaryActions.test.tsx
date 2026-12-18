import { fireEvent, render } from '@testing-library/react-native';
import type { Reminder } from '@/domain/types';
import { MicFab } from '@/components/MicFab';
import { SwipeableReminderRow } from '@/components/SwipeableReminderRow';
import { Alert } from 'react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: mockPush } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});

it('ouvre la création avec le bouton Ajouter', () => {
  const { router } = jest.requireMock('expo-router');
  router.push = mockPush;
  const screen = render(<MicFab />);
  fireEvent.press(screen.getByLabelText('Ajouter une tâche'));
  expect(mockPush).toHaveBeenCalledWith('/reminder/new');
});

it('permet de terminer une tâche sans geste caché', () => {
  const task = { id: '1', title: 'Appeler Paul', status: 'active', dueAt: null, recurrence: 'none',
    priority: 'normal', categoryId: null, notes: null, hasTime: false, weekday: null,
    notificationIds: [], createdAt: 0, updatedAt: 0, completedAt: null } as Reminder;
  const complete = jest.fn();
  const screen = render(<SwipeableReminderRow reminder={task} category={null} onComplete={complete}
    onDelete={jest.fn()} onPress={jest.fn()} />);
  fireEvent.press(screen.getByLabelText('Terminer Appeler Paul'));
  expect(complete).toHaveBeenCalledWith(task);
});

it('propose la suppression par un bouton visible puis une confirmation', () => {
  const task = { id: '2', title: 'Faire les courses', status: 'active', dueAt: null, recurrence: 'none',
    priority: 'normal', categoryId: null, notes: null, hasTime: false, weekday: null,
    notificationIds: [], createdAt: 0, updatedAt: 0, completedAt: null } as Reminder;
  const remove = jest.fn();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const screen = render(<SwipeableReminderRow reminder={task} category={null} onComplete={jest.fn()}
    onDelete={remove} onPress={jest.fn()} />);
  fireEvent.press(screen.getByLabelText('Options pour Faire les courses'));
  expect(remove).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0]?.[2];
  buttons?.find((button) => button.text === 'Supprimer')?.onPress?.();
  expect(remove).toHaveBeenCalledWith(task);
  alert.mockRestore();
});
