import { renderHook, act, waitFor } from '@testing-library/react-native';

import type { Category, Reminder } from '@/domain/types';
import type { ReminderService } from '@/services/reminderService';
import { useReminders } from '@/hooks/useReminders';

/**
 * Tests du hook des listes : chargement au focus, terminer / supprimer avec
 * annulation. Le service est simulé : on vérifie l'orchestration du hook.
 */

/** Service simulé minimal, pilotable par les tests. */
function createFakeService(): jest.Mocked<
  Pick<
    ReminderService,
    'listActive' | 'listDone' | 'listCategories' | 'completeReminder' | 'deleteReminder' | 'restoreReminder'
  >
> {
  return {
    listActive: jest.fn<Reminder[], []>(() => []),
    listDone: jest.fn<Reminder[], []>(() => []),
    listCategories: jest.fn<Category[], []>(() => []),
    completeReminder: jest.fn<Promise<Reminder | null>, [id: string]>(async () => null),
    deleteReminder: jest.fn<Promise<boolean>, [id: string]>(async () => true),
    restoreReminder: jest.fn<Promise<void>, [snapshot: Reminder, actedFrom: number]>(
      async () => undefined,
    ),
  };
}

let mockService: ReturnType<typeof createFakeService>;

jest.mock('@/hooks/useNotificationResponses', () => ({
  useAppReminderService: () => mockService as unknown as ReminderService,
  useNotificationResponses: () => undefined,
}));

jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
}));

/** Rappel de fabrication. */
function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'reminder-1',
    title: 'Appeler le fournisseur',
    notes: null,
    dueAt: 1_700_000_000_000,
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

/** Le hook enregistre un effet de focus : on le déclenche manuellement. */
function triggerFocusEffect(renderResult: { result: { current: { refresh: () => Promise<void> } } }) {
  const { useFocusEffect } = jest.requireMock('expo-router') as {
    useFocusEffect: jest.Mock;
  };
  const effect = useFocusEffect.mock.calls.at(-1)?.[0] as (() => void) | undefined;
  if (effect) {
    effect();
  }
  return renderResult;
}

describe('useReminders', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockService = createFakeService();
  });

  it('charge les rappels actifs et les catégories', async () => {
    mockService.listActive.mockReturnValue([makeReminder()]);
    mockService.listCategories.mockReturnValue([
      { id: 'cat-travail', name: 'Travail', color: '#4F80E1', icon: 'briefcase' },
    ]);

    const { result } = renderHook(() => useReminders('active'));
    triggerFocusEffect({ result });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.reminders).toHaveLength(1);
    expect(result.current.categoriesById.get('cat-travail')?.name).toBe('Travail');
  });

  it('termine un rappel et propose l\u2019annulation', async () => {
    const reminder = makeReminder();
    mockService.listActive.mockReturnValue([reminder]);

    const { result } = renderHook(() => useReminders('active'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.complete(reminder);
    });

    expect(mockService.completeReminder).toHaveBeenCalledWith('reminder-1');
    expect(result.current.pendingUndo?.message).toBe('Rappel terminé');
    expect(result.current.pendingUndo?.snapshot.id).toBe('reminder-1');
  });

  it('supprime un rappel et propose l\u2019annulation', async () => {
    const reminder = makeReminder();
    mockService.listActive.mockReturnValue([reminder]);

    const { result } = renderHook(() => useReminders('active'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.remove(reminder);
    });

    expect(mockService.deleteReminder).toHaveBeenCalledWith('reminder-1');
    expect(result.current.pendingUndo?.message).toBe('Rappel supprimé');
  });

  it('restaure le rappel via le service quand on annule', async () => {
    const reminder = makeReminder();
    mockService.listActive.mockReturnValue([reminder]);

    const { result } = renderHook(() => useReminders('active'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.remove(reminder);
    });
    await act(async () => {
      await result.current.undo();
    });

    expect(mockService.restoreReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'reminder-1' }),
      expect.any(Number),
    );
    expect(result.current.pendingUndo).toBeNull();
  });

  it('ferme la barre d\u2019annulation sans restaurer', async () => {
    const reminder = makeReminder();
    mockService.listActive.mockReturnValue([reminder]);

    const { result } = renderHook(() => useReminders('active'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.remove(reminder);
    });
    act(() => {
      result.current.dismissUndo();
    });

    expect(result.current.pendingUndo).toBeNull();
    expect(mockService.restoreReminder).not.toHaveBeenCalled();
  });

  it('charge les rappels terminés pour l\u2019historique', async () => {
    const done = makeReminder({ status: 'done', completedAt: 1_700_000_100_000 });
    mockService.listDone.mockReturnValue([done]);

    const { result } = renderHook(() => useReminders('done'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.reminders).toEqual([done]);
    expect(mockService.listActive).not.toHaveBeenCalled();
  });
});
