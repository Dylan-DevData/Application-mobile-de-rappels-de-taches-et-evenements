import * as Notifications from 'expo-notifications';

import type { Reminder } from '@/domain/types';
import {
  buildTrigger,
  configureForegroundHandler,
  expoNotificationScheduler,
  NOTIFICATION_CHANNEL_ID,
  requestNotificationPermission,
  setupAndroidChannelAndCategory,
} from '@/services/notificationService';

/**
 * Tests du service de notifications avec expo-notifications simulé.
 * On vérifie surtout le mapping rappel → déclencheur, cœur du service.
 */

/** Construit expo-notifications simulé pour le module entier. */
jest.mock('expo-notifications', () => {
  const schedule = jest.fn(async () => 'notif-1');
  return {
    AndroidImportance: { MAX: 5 },
    SchedulableTriggerInputTypes: {
      CALENDAR: 'calendar',
      DAILY: 'daily',
      WEEKLY: 'weekly',
      MONTHLY: 'monthly',
      YEARLY: 'yearly',
      DATE: 'date',
      TIME_INTERVAL: 'timeInterval',
    },
    AndroidNotificationVisibility: { PUBLIC: 'public' },
    IosAuthorizationStatus: { AUTHORIZED: 2, PROVISIONAL: 4 },
    scheduleNotificationAsync: schedule,
    cancelScheduledNotificationAsync: jest.fn(async () => undefined),
    getAllScheduledNotificationsAsync: jest.fn(async () => []),
    setNotificationChannelAsync: jest.fn(async () => null),
    setNotificationCategoryAsync: jest.fn(async () => undefined),
    setNotificationHandler: jest.fn(),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true, ios: { status: 2 } })),
  };
});


/** Rappel de fabrication pour les tests. */
function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'reminder-1',
    title: 'Appeler le fournisseur',
    notes: null,
    dueAt: new Date(2024, 0, 15, 8, 30, 0, 0).getTime(),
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

describe('notificationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('mapping des déclencheurs', () => {
    it('utilise un déclencheur à date pour un rappel unique', () => {
      const reminder = makeReminder();
      const trigger = buildTrigger(reminder);

      expect(trigger).toEqual({
        type: 'date',
        channelId: NOTIFICATION_CHANNEL_ID,
        date: reminder.dueAt,
      });
    });

    it('utilise un déclencheur quotidien avec heure et minute', () => {
      const reminder = makeReminder({ recurrence: 'daily' });
      const trigger = buildTrigger(reminder);

      expect(trigger).toEqual({
        type: 'daily',
        channelId: NOTIFICATION_CHANNEL_ID,
        hour: 8,
        minute: 30,
      });
    });

    it('utilise un déclencheur hebdomadaire avec le jour en convention Expo', () => {
      // 15 janvier 2024 est un lundi, soit 2 en convention Expo (1 = dimanche).
      const reminder = makeReminder({ recurrence: 'weekly', weekday: 2 });
      const trigger = buildTrigger(reminder);

      expect(trigger).toEqual({
        type: 'weekly',
        channelId: NOTIFICATION_CHANNEL_ID,
        weekday: 2,
        hour: 8,
        minute: 30,
      });
    });

    it('retombe sur le jour de la date si weekday est absent (hebdomadaire)', () => {
      const reminder = makeReminder({ recurrence: 'weekly', weekday: null });
      const trigger = buildTrigger(reminder);

      expect((trigger as { weekday: number }).weekday).toBe(2);
    });

    it('utilise un déclencheur mensuel avec le quantième du mois', () => {
      const reminder = makeReminder({ recurrence: 'monthly' });
      const trigger = buildTrigger(reminder);

      expect(trigger).toEqual({
        type: 'monthly',
        channelId: NOTIFICATION_CHANNEL_ID,
        day: 15,
        hour: 8,
        minute: 30,
      });
    });
  });

  describe('programmation', () => {
    it('programme la notification avec le titre du rappel et son identifiant', async () => {
      const reminder = makeReminder({ dueAt: Date.now() + 3_600_000 });
      const id = await expoNotificationScheduler.schedule(reminder);

      expect(id).toBe('notif-1');
      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.objectContaining({
            title: 'Appeler le fournisseur',
            categoryIdentifier: 'REMINDER',
            data: { reminderId: 'reminder-1' },
          }),
        }),
      );
    });

    it('renvoie null sans programmer pour un rappel sans date', async () => {
      const id = await expoNotificationScheduler.schedule(makeReminder({ dueAt: null }));

      expect(id).toBeNull();
      expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    });

    it('renvoie null sans programmer pour un rappel ponctuel déjà passé', async () => {
      const id = await expoNotificationScheduler.schedule(
        makeReminder({ dueAt: new Date(2020, 0, 15, 8, 30, 0, 0).getTime() }),
      );

      expect(id).toBeNull();
      expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    });

    it('liste les identifiants programmés', async () => {
      (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
        { identifier: 'notif-a' },
        { identifier: 'notif-b' },
      ]);

      const ids = await expoNotificationScheduler.getAllScheduledIds();
      expect(ids).toEqual(['notif-a', 'notif-b']);
    });

    it('ne réconcilie pas les notifications propres à Mr Robot comme des rappels orphelins', async () => {
      (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
        { identifier: 'notif-a' }, { identifier: 'mrrobot-daily:morning' },
      ]);
      expect(await expoNotificationScheduler.getAllScheduledIds()).toEqual(['notif-a']);
    });
  });

  describe('configuration', () => {
    it('enregistre le handler premier plan', () => {
      configureForegroundHandler();

      expect(Notifications.setNotificationHandler).toHaveBeenCalledTimes(1);
    });

    it('crée le canal Android à importance maximale', async () => {
      await setupAndroidChannelAndCategory();

      expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
        NOTIFICATION_CHANNEL_ID,
        expect.objectContaining({ name: 'Mr Robot', importance: 5 }),
      );
    });

    it('crée la catégorie avec les actions Terminé et Reporter', async () => {
      await setupAndroidChannelAndCategory();

      expect(Notifications.setNotificationCategoryAsync).toHaveBeenCalledWith(
        'REMINDER',
        expect.arrayContaining([
          expect.objectContaining({ identifier: 'DONE', buttonTitle: 'Terminé' }),
          expect.objectContaining({ identifier: 'SNOOZE_10', buttonTitle: 'Reporter de 10 min' }),
        ]),
      );
    });

    it('demande la permission et renvoie vrai si accordée', async () => {
      const granted = await requestNotificationPermission();

      expect(granted).toBe(true);
      expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    });

    it('renvoie vrai si la permission iOS est déjà autorisée (granted faux)', async () => {
      (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        granted: false,
        ios: { status: 2 },
      });

      expect(await requestNotificationPermission()).toBe(true);
    });

    it('renvoie faux si la permission est refusée', async () => {
      (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        granted: false,
        ios: { status: 0 },
      });

      expect(await requestNotificationPermission()).toBe(false);
    });
  });
});
