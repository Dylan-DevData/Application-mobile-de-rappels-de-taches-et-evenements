import * as Notifications from 'expo-notifications';
import type { Reminder } from '@/domain/types';
import type { RoutineSettings } from '@/services/dailyDataService';
import { NOTIFICATION_CATEGORY_ID, NOTIFICATION_CHANNEL_ID } from '@/services/notificationService';

/** Les notifications de Mr Robot ont leur propre espace, distinct des rappels. */
export const DAILY_NOTIFICATION_PREFIX = 'mrrobot-daily:';
const morningId = `${DAILY_NOTIFICATION_PREFIX}morning`;
const eveningId = `${DAILY_NOTIFICATION_PREFIX}evening`;
const focusId = `${DAILY_NOTIFICATION_PREFIX}focus`;
const followUpId = (id: string, index: number) => `${DAILY_NOTIFICATION_PREFIX}followup:${id}:${index}`;

export async function requestDailyNotifications(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (isGranted(existing)) return true;
  return isGranted(await Notifications.requestPermissionsAsync());
}
function isGranted(status: Notifications.NotificationPermissionsStatus): boolean {
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.AUTHORIZED ||
    status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}
export async function hasDailyNotifications(): Promise<boolean> { return isGranted(await Notifications.getPermissionsAsync()); }

export async function syncRoutineNotifications(settings: RoutineSettings): Promise<void> {
  for (const [identifier, enabled, hour, period] of [
    [morningId, settings.morningEnabled, settings.morningHour, 'morning'],
    [eveningId, settings.eveningEnabled, settings.eveningHour, 'evening'],
  ] as const) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
    if (enabled) {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: 'Mr Robot', body: period === 'morning' ? 'Ton programme du jour t’attend.' : 'Prends un moment pour revoir ta journée.', data: { dailyRoute: period }, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, channelId: NOTIFICATION_CHANNEL_ID, hour, minute: 0 },
      });
    }
  }
}

export async function cancelFollowUps(id: string): Promise<void> {
  await Promise.all([1, 2, 3].map((index) => Notifications.cancelScheduledNotificationAsync(followUpId(id, index))));
}
export async function cancelAllFollowUps(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((item) => item.identifier.startsWith(`${DAILY_NOTIFICATION_PREFIX}followup:`))
    .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}

/** Jusqu'à trois relances ponctuelles, annulées dès que le rappel change. */
export async function scheduleFollowUps(reminder: Reminder, settings: RoutineSettings, now = Date.now()): Promise<void> {
  await cancelFollowUps(reminder.id);
  if (reminder.status !== 'active' || reminder.recurrence !== 'none' || reminder.dueAt === null) return;
  const count = Math.max(0, Math.min(3, Math.floor(settings.followUpCount)));
  const minutes = Math.max(10, Math.min(1440, Math.floor(settings.followUpMinutes)));
  for (let index = 1; index <= count; index += 1) {
    const triggerAt = reminder.dueAt + index * minutes * 60_000;
    if (triggerAt <= now) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: followUpId(reminder.id, index),
      content: { title: 'Mr Robot', body: `Ta tâche « ${reminder.title} » est-elle terminée ?`, sound: 'default',
        categoryIdentifier: NOTIFICATION_CATEGORY_ID, data: { reminderId: reminder.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, channelId: NOTIFICATION_CHANNEL_ID,
        date: triggerAt },
    });
  }
}

export async function scheduleFocus(endAt: number, label: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(focusId);
  await Notifications.scheduleNotificationAsync({
    identifier: focusId,
    content: { title: 'Mr Robot', body: label === 'pause' ? 'Ta pause est terminée.' : 'Ta séance de concentration est terminée. Tu peux prendre une pause.',
      data: { dailyRoute: 'focus' }, sound: 'default' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, channelId: NOTIFICATION_CHANNEL_ID, date: endAt },
  });
}
export async function cancelFocus(): Promise<void> { await Notifications.cancelScheduledNotificationAsync(focusId); }
