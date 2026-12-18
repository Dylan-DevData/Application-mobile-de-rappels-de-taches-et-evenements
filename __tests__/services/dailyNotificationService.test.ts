import * as Notifications from 'expo-notifications';
import type { Reminder } from '@/domain/types';
import { DEFAULT_ROUTINES } from '@/services/dailyDataService';
import { cancelAllFollowUps, cancelFollowUps, requestDailyNotifications, scheduleFollowUps, scheduleFocus, syncRoutineNotifications } from '@/services/dailyNotificationService';

jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: jest.fn(async () => 'ok'), cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  IosAuthorizationStatus: { AUTHORIZED: 2, PROVISIONAL: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' }, AndroidImportance: { MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 'public' },
}));

describe('notifications de Mr Robot', () => {
  beforeEach(() => jest.clearAllMocks());
  it('accepte les notifications iOS provisoires déjà autorisées', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, ios: { status: 4 } });
    expect(await requestDailyNotifications()).toBe(true);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
  it('programme les bilans choisis et annule ceux désactivés', async () => {
    await syncRoutineNotifications({ ...DEFAULT_ROUTINES, morningEnabled: true, morningHour: 7 });
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({ identifier: 'mrrobot-daily:morning', trigger: expect.objectContaining({ hour: 7, type: 'daily' }) }));
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('mrrobot-daily:evening');
  });
  it('limite les relances et les lie à la tâche, puis permet leur annulation', async () => {
    const reminder = { id: 'r1', title: 'Appeler', status: 'active', dueAt: 100_000, recurrence: 'none' } as Reminder;
    await scheduleFollowUps(reminder, { ...DEFAULT_ROUTINES, followUpCount: 2, followUpMinutes: 15 }, 0);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(1, expect.objectContaining({ identifier: 'mrrobot-daily:followup:r1:1', trigger: expect.objectContaining({ date: 1_000_000 }), content: expect.objectContaining({ data: { reminderId: 'r1' } }) }));
    await cancelFollowUps('r1');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('mrrobot-daily:followup:r1:2');
  });
  it('ne programme pas de relances pour une tâche passée ou répétitive', async () => {
    await scheduleFollowUps({ id: 'r', status: 'active', dueAt: 1, recurrence: 'none' } as Reminder, { ...DEFAULT_ROUTINES, followUpCount: 1 }, 3_600_002);
    await scheduleFollowUps({ id: 'r', status: 'active', dueAt: 3, recurrence: 'daily' } as Reminder, { ...DEFAULT_ROUTINES, followUpCount: 1 }, 2);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
  it('reprogramme uniquement les relances encore futures après l’échéance', async () => {
    await scheduleFollowUps({ id: 'r', title: 'Appel', status: 'active', dueAt: 100_000, recurrence: 'none' } as Reminder,
      { ...DEFAULT_ROUTINES, followUpCount: 2, followUpMinutes: 15 }, 1_100_000);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({ identifier: 'mrrobot-daily:followup:r:2' }));
  });
  it('programme la fin de concentration avec une date précise', async () => {
    await scheduleFocus(123_000, 'focus');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({ identifier: 'mrrobot-daily:focus', trigger: expect.objectContaining({ date: 123_000 }) }));
  });
  it('nettoie les relances avant une restauration sans supprimer les bilans', async () => {
    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
      { identifier: 'mrrobot-daily:followup:old:1' }, { identifier: 'mrrobot-daily:morning' },
    ]);
    await cancelAllFollowUps();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('mrrobot-daily:followup:old:1');
  });
});
