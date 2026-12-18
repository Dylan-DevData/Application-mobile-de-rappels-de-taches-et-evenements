import notifee, { RepeatFrequency, TriggerType } from '@notifee/react-native';

import type { Reminder } from '@/domain/types';
import {
  buildNotifeeTrigger,
  NOTIFEE_CHANNEL_ID,
  notifeeNotificationScheduler,
  setupNotifeeChannel,
} from '@/services/notifeeScheduler';

/**
 * Tests du planificateur plein écran (Notifee, phase 10) avec le module
 * natif simulé globalement (jest.setup.js). On vérifie le mapping
 * rappel → déclencheur (cœur du service), le contenu de la notification
 * (canal plein écran, intention plein écran) et la réconciliation.
 * Les dates de référence sont fixes, comme pour les tests du domaine.
 */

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

/** Instant de référence fixe : lundi 15 janvier 2024, 10 h 00. */
const NOW = new Date(2024, 0, 15, 10, 0, 0, 0).getTime();

describe('buildNotifeeTrigger', () => {
  it('rappel unique : déclencheur TIMESTAMP à la date exacte', () => {
    const reminder = makeReminder();
    const trigger = buildNotifeeTrigger(reminder, NOW);

    expect(trigger.type).toBe(TriggerType.TIMESTAMP);
    expect(trigger.timestamp).toBe(reminder.dueAt);
    // Alarme exacte : indispensable pour un réveil fiable.
    expect(trigger.alarmManager).toBe(true);
    expect(trigger.repeatFrequency).toBeUndefined();
  });

  it('rappel unique à échéance passée : la date est conservée telle quelle', () => {
    // 8 h 30 est déjà passée à 10 h. Un rappel unique n'a pas d'occurrence
    // suivante : on garde la date (Notifee la délivre aussitôt ou l'ignore).
    const reminder = makeReminder();
    const trigger = buildNotifeeTrigger(reminder, NOW);

    expect(trigger.timestamp).toBe(reminder.dueAt);
  });

  it('rappel répétitif à échéance passée : prochaine occurrence future', () => {
    const reminder = makeReminder({ recurrence: 'daily' });
    const trigger = buildNotifeeTrigger(reminder, NOW);

    expect(trigger.timestamp).toBeGreaterThan(NOW);
  });

  it('rappel quotidien : répétition DAILY sur la prochaine occurrence', () => {
    const reminder = makeReminder({ recurrence: 'daily' });
    const trigger = buildNotifeeTrigger(reminder, NOW);

    expect(trigger.repeatFrequency).toBe(RepeatFrequency.DAILY);
    expect(trigger.timestamp).toBe(new Date(2024, 0, 16, 8, 30, 0, 0).getTime());
  });

  it('rappel hebdomadaire : répétition WEEKLY au jour de la semaine voulu', () => {
    // Semaine Expo : 2 = lundi. Prochain lundi 8 h 30 après le 15/01 10 h
    // : le 22 janvier 2024.
    const reminder = makeReminder({ recurrence: 'weekly', weekday: 2 });
    const trigger = buildNotifeeTrigger(reminder, NOW);

    expect(trigger.repeatFrequency).toBe(RepeatFrequency.WEEKLY);
    expect(trigger.timestamp).toBe(new Date(2024, 0, 22, 8, 30, 0, 0).getTime());
  });

  it('rappel mensuel : occurrence suivante à date fixe, sans répétition native', () => {
    // Notifee n'a pas de répétition mensuelle : on programme la prochaine
    // occurrence (15 février 2024, 8 h 30) ; les suivantes sont replanifiées
    // par le service et la réconciliation.
    const reminder = makeReminder({ recurrence: 'monthly' });
    const trigger = buildNotifeeTrigger(reminder, NOW);

    expect(trigger.repeatFrequency).toBeUndefined();
    expect(trigger.timestamp).toBe(new Date(2024, 1, 15, 8, 30, 0, 0).getTime());
  });
});

describe('notifeeNotificationScheduler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('schedule crée la notification plein écran avec l’identifiant du rappel', async () => {
    const reminder = makeReminder({ dueAt: Date.now() + 3_600_000 });
    const id = await notifeeNotificationScheduler.schedule(reminder);

    expect(id).toBe(reminder.id);
    expect(notifee.createTriggerNotification).toHaveBeenCalledTimes(1);
    const [content, trigger] = (notifee.createTriggerNotification as jest.Mock).mock
      .calls[0];
    expect(content.id).toBe(reminder.id);
    expect(content.title).toBe(reminder.title);
    expect(content.data).toEqual({ reminderId: reminder.id });
    expect(content.android.channelId).toBe(NOTIFEE_CHANNEL_ID);
    expect(content.android.fullScreenAction).toEqual({ id: 'default', launchActivity: 'default' });
    expect(content.android.pressAction).toEqual({ id: 'default', launchActivity: 'default' });
    expect(trigger.type).toBe(TriggerType.TIMESTAMP);
  });

  it('schedule crée le canal (idempotent)', async () => {
    await notifeeNotificationScheduler.schedule(makeReminder({ dueAt: Date.now() + 3_600_000 }));

    expect(notifee.createChannel).toHaveBeenCalledTimes(1);
    const channel = (notifee.createChannel as jest.Mock).mock.calls[0][0];
    expect(channel.id).toBe(NOTIFEE_CHANNEL_ID);
    expect(channel.vibration).toBe(true);
  });

  it('schedule renvoie null pour un rappel sans date (rien à programmer)', async () => {
    const id = await notifeeNotificationScheduler.schedule(makeReminder({ dueAt: null }));

    expect(id).toBeNull();
    expect(notifee.createTriggerNotification).not.toHaveBeenCalled();
  });

  it('schedule renvoie null pour un rappel ponctuel déjà passé (rien à annoncer)', async () => {
    const id = await notifeeNotificationScheduler.schedule(
      makeReminder({ dueAt: new Date(2020, 0, 15, 8, 30, 0, 0).getTime() }),
    );

    expect(id).toBeNull();
    expect(notifee.createTriggerNotification).not.toHaveBeenCalled();
  });

  it('cancel annule la notification programmée', async () => {
    await notifeeNotificationScheduler.cancel('reminder-1');

    expect(notifee.cancelTriggerNotification).toHaveBeenCalledWith('reminder-1');
  });

  it('getAllScheduledIds liste les identifiants programmés', async () => {
    (notifee.getTriggerNotificationIds as jest.Mock).mockResolvedValue([
      'reminder-1',
      'reminder-2',
    ]);

    const ids = await notifeeNotificationScheduler.getAllScheduledIds();

    expect(ids).toEqual(['reminder-1', 'reminder-2']);
  });

  it('cancelEverything annule tout ce qui est programmé puis affiché', async () => {
    (notifee.getTriggerNotificationIds as jest.Mock).mockResolvedValue(['a', 'b']);

    await notifeeNotificationScheduler.cancelEverything?.();

    expect(notifee.cancelTriggerNotification).toHaveBeenCalledWith('a');
    expect(notifee.cancelTriggerNotification).toHaveBeenCalledWith('b');
    expect(notifee.cancelAllNotifications).toHaveBeenCalledTimes(1);
  });
});

describe('setupNotifeeChannel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('crée un canal à importance haute avec vibration', async () => {
    await setupNotifeeChannel();

    const channel = (notifee.createChannel as jest.Mock).mock.calls[0][0];
    expect(channel.id).toBe(NOTIFEE_CHANNEL_ID);
    expect(channel.importance).toBeDefined();
    expect(channel.vibration).toBe(true);
  });
});
