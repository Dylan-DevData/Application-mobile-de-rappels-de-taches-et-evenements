import { createTestDatabase } from '../helpers/testDb';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { NotificationScheduler } from '@/services/notificationService';
import type { SpeechAlarmPort } from '@/services/speechAlarmService';
import { createReminderService, type ReminderService } from '@/services/reminderService';
import type { Reminder } from '@/domain/types';

/**
 * Tests du service des rappels avec un scheduler simulé :
 * création, modification, complétion (unique et répétitive), report,
 * suppression et réconciliation. La base est la source de vérité.
 */

/** Instant de référence fixe : lundi 15 janvier 2024 à 10h00. */
const NOW = new Date(2024, 0, 15, 10, 0, 0, 0).getTime();

/** Horizon de test : 100 000 notifications, largement suffisant. */
let nextNotificationId = 1;

/** Scheduler simulé : mémorise les notifications programmées et annulées. */
function createFakeScheduler(): NotificationScheduler & {
  scheduled: Map<string, unknown>;
  cancelled: string[];
} {
  const scheduled = new Map<string, unknown>();
  const cancelled: string[] = [];
  return {
    scheduled,
    cancelled,
    async schedule(reminder) {
      if (reminder.dueAt === null) {
        return null;
      }
      const id = `notif-${nextNotificationId}`;
      nextNotificationId += 1;
      scheduled.set(id, reminder.dueAt);
      return id;
    },
    async cancel(id) {
      if (!scheduled.has(id)) {
        throw new Error(`notification inconnue : ${id}`);
      }
      scheduled.delete(id);
      cancelled.push(id);
    },
    async getAllScheduledIds() {
      return [...scheduled.keys()];
    },
  };
}

describe('reminderService', () => {
  let db: SQLiteDatabase;
  let scheduler: ReturnType<typeof createFakeScheduler>;
  let service: ReminderService;

  beforeEach(async () => {
    db = createTestDatabase();
    scheduler = createFakeScheduler();
    service = createReminderService({ db, scheduler, now: () => NOW });
  });

  describe('réveil vocal (speechAlarm)', () => {
    /** Port simulé : mémorise les réveils vocaux programmés et annulés. */
    function createFakeSpeechAlarm(): SpeechAlarmPort & {
      scheduled: Map<string, Reminder>;
      cancelled: string[];
    } {
      const scheduled = new Map<string, Reminder>();
      const cancelled: string[] = [];
      return {
        scheduled,
        cancelled,
        scheduleForReminder(reminder) {
          scheduled.set(reminder.id, reminder);
        },
        cancel(reminderId) {
          cancelled.push(reminderId);
          scheduled.delete(reminderId);
        },
      };
    }

    it('programme la lecture vocale en même temps que la notification', async () => {
      const speechAlarm = createFakeSpeechAlarm();
      const serviceWithVoice = createReminderService({
        db,
        scheduler,
        speechAlarm,
        now: () => NOW,
      });

      const reminder = await serviceWithVoice.createReminder({
        title: 'Appeler maman',
        dueAt: NOW + 60_000,
      });

      expect(speechAlarm.scheduled.has(reminder.id)).toBe(true);
      expect(speechAlarm.scheduled.get(reminder.id)?.dueAt).toBe(NOW + 60_000);
    });

    it('synchronise les rappels existants lorsque la voix est activée ou désactivée', async () => {
      const speechAlarm = createFakeSpeechAlarm();
      const voiceService = createReminderService({ db, scheduler, speechAlarm, now: () => NOW });
      const future = await voiceService.createReminder({ title: 'À venir', dueAt: NOW + 60_000 });
      const past = await voiceService.createReminder({ title: 'Passé', dueAt: NOW - 60_000 });
      const recurring = await voiceService.createReminder({
        title: 'Chaque jour', dueAt: NOW - 60_000, recurrence: 'daily',
      });
      const unscheduled = await voiceService.createReminder({ title: 'Sans date' });

      voiceService.syncVoiceAlarms(false);
      expect(speechAlarm.scheduled.size).toBe(0);

      voiceService.syncVoiceAlarms(true);
      expect([...speechAlarm.scheduled.keys()].sort()).toEqual([future.id, recurring.id].sort());
      expect(speechAlarm.scheduled.get(recurring.id)?.dueAt).toBeGreaterThan(NOW);
      expect(speechAlarm.scheduled.has(past.id)).toBe(false);
      expect(speechAlarm.scheduled.has(unscheduled.id)).toBe(false);
    });

    it('ne programme pas la voix pour un rappel sans date (rien à lire)', async () => {
      const speechAlarm = createFakeSpeechAlarm();
      const serviceWithVoice = createReminderService({
        db,
        scheduler,
        speechAlarm,
        now: () => NOW,
      });

      await serviceWithVoice.createReminder({ title: 'Sans date', dueAt: null });

      expect(speechAlarm.scheduled.size).toBe(0);
    });

    it('annule le réveil vocal à la suppression du rappel', async () => {
      const speechAlarm = createFakeSpeechAlarm();
      const serviceWithVoice = createReminderService({
        db,
        scheduler,
        speechAlarm,
        now: () => NOW,
      });

      const reminder = await serviceWithVoice.createReminder({
        title: 'À supprimer',
        dueAt: NOW + 60_000,
      });
      await serviceWithVoice.deleteReminder(reminder.id);

      expect(speechAlarm.cancelled).toContain(reminder.id);
    });

    it('annule le réveil vocal à la complétion d\u2019un rappel unique', async () => {
      const speechAlarm = createFakeSpeechAlarm();
      const serviceWithVoice = createReminderService({
        db,
        scheduler,
        speechAlarm,
        now: () => NOW,
      });

      const reminder = await serviceWithVoice.createReminder({
        title: 'À finir',
        dueAt: NOW + 60_000,
      });
      await serviceWithVoice.completeReminder(reminder.id);

      expect(speechAlarm.cancelled).toContain(reminder.id);
    });
  });

  it('annule les relances lors de la complétion et du report', async () => {
    const followUps = { cancel: jest.fn(async () => undefined), schedule: jest.fn(async () => undefined) };
    const withFollowUps = createReminderService({ db, scheduler, followUps, now: () => NOW });
    const first = await withFollowUps.createReminder({ title: 'Appel', dueAt: NOW + 60_000 });
    expect(followUps.schedule).toHaveBeenCalledWith(expect.objectContaining({ id: first.id }));
    await withFollowUps.completeReminder(first.id);
    expect(followUps.cancel).toHaveBeenCalledWith(first.id);
    const second = await withFollowUps.createReminder({ title: 'Courses', dueAt: NOW + 60_000 });
    const previousNotification = second.notificationIds[0]!;
    await withFollowUps.snoozeReminder(second.id, 10);
    expect(scheduler.scheduled.has(previousNotification)).toBe(false);
    expect(followUps.cancel).toHaveBeenCalledWith(second.id);
  });

  it('conserve les relances futures quand une notification ponctuelle a déjà été délivrée', async () => {
    let current = NOW;
    const followUps = { cancel: jest.fn(async () => undefined), schedule: jest.fn(async () => undefined) };
    const withFollowUps = createReminderService({ db, scheduler, followUps, now: () => current });
    const reminder = await withFollowUps.createReminder({ title: 'Appel', dueAt: NOW + 60_000 });
    scheduler.scheduled.clear();
    current += 120_000;
    followUps.cancel.mockClear();
    await withFollowUps.reconcileNotifications();
    expect(followUps.cancel).not.toHaveBeenCalled();
    expect(withFollowUps.getReminder(reminder.id)?.notificationIds).toEqual([]);
  });

  describe('création', () => {
    it('enregistre le rappel et programme sa notification', async () => {
      const dueAt = NOW + 60 * 60_000;
      const reminder = await service.createReminder({ title: 'Appeler le fournisseur', dueAt });

      expect(reminder.status).toBe('active');
      expect(reminder.dueAt).toBe(dueAt);
      expect(reminder.notificationIds).toHaveLength(1);
      expect(scheduler.scheduled.size).toBe(1);
    });

    it('ne programme rien pour un rappel sans date', async () => {
      const reminder = await service.createReminder({ title: 'Sans date' });

      expect(reminder.notificationIds).toEqual([]);
      expect(scheduler.scheduled.size).toBe(0);
    });

    it('programme une notification répétitive unique pour un rappel quotidien', async () => {
      const reminder = await service.createReminder({
        title: 'Médicament',
        dueAt: NOW,
        recurrence: 'daily',
      });

      // Un déclencheur natif « daily » suffit : une seule notification.
      expect(reminder.notificationIds).toHaveLength(1);
    });
  });

  describe('modification', () => {
    it('annule l\u2019ancienne notification et reprogramme', async () => {
      const reminder = await service.createReminder({ title: 'Avant', dueAt: NOW + 60_000 });
      const oldNotificationId = reminder.notificationIds[0];

      const updated = await service.updateReminder({
        ...reminder,
        dueAt: NOW + 2 * 60_000,
        title: 'Après',
      });

      expect(updated?.title).toBe('Après');
      expect(scheduler.cancelled).toEqual([oldNotificationId]);
      expect(updated?.notificationIds[0]).not.toBe(oldNotificationId);
      expect(scheduler.scheduled.size).toBe(1);
    });

    it('renvoie null si le rappel n\u2019existe pas', async () => {
      const ghost = await service.createReminder({ title: 'Fantôme' });
      await service.deleteReminder(ghost.id);

      const result = await service.updateReminder(ghost);
      expect(result).toBeNull();
    });
  });

  describe('complétion', () => {
    it('termine un rappel unique et vide ses notifications', async () => {
      const reminder = await service.createReminder({ title: 'Unique', dueAt: NOW + 60_000 });

      const completed = await service.completeReminder(reminder.id);

      expect(completed?.status).toBe('done');
      expect(completed?.completedAt).toBe(NOW);
      expect(completed?.notificationIds).toEqual([]);
      expect(scheduler.scheduled.size).toBe(0);
    });

    it('fait avancer un rappel quotidien vers le lendemain', async () => {
      const reminder = await service.createReminder({
        title: 'Médicament',
        dueAt: NOW - 60_000,
        recurrence: 'daily',
      });

      const completed = await service.completeReminder(reminder.id);

      expect(completed?.status).toBe('active');
      expect(completed?.dueAt).toBe(new Date(2024, 0, 16, 9, 59, 0, 0).getTime());
      expect(completed?.notificationIds).toHaveLength(1);
    });

    it('archive l\u2019occurrence terminée dans l\u2019historique', async () => {
      const reminder = await service.createReminder({
        title: 'Médicament',
        dueAt: NOW - 60_000,
        recurrence: 'daily',
      });

      await service.completeReminder(reminder.id);

      const rows = db.getAllSync('SELECT * FROM occurrences');
      expect(rows).toHaveLength(1);
    });

    it('termine un rappel répétitif sans prochaine occurrence possible', async () => {
      // Cas théorique : nextOccurrence renvoie null pour un rappel unique.
      const reminder = await service.createReminder({ title: 'Simple', dueAt: NOW, recurrence: 'none' });
      const completed = await service.completeReminder(reminder.id);
      expect(completed?.status).toBe('done');
    });

    it('renvoie null si le rappel n\u2019existe pas', async () => {
      expect(await service.completeReminder('inconnu')).toBeNull();
    });
  });

  describe('report', () => {
    it('repousse un rappel unique de 10 minutes', async () => {
      const reminder = await service.createReminder({ title: 'Pause', dueAt: NOW + 60_000 });

      const snoozed = await service.snoozeReminder(reminder.id, 10);

      expect(snoozed?.dueAt).toBe(NOW + 10 * 60_000);
      expect(snoozed?.hasTime).toBe(true);
      expect(snoozed?.status).toBe('active');
      expect(snoozed?.notificationIds).toHaveLength(1);
    });

    it('archive l\u2019occurrence reportée d\u2019un rappel répétitif', async () => {
      const reminder = await service.createReminder({
        title: 'Médicament',
        dueAt: NOW - 60_000,
        recurrence: 'daily',
      });

      const snoozed = await service.snoozeReminder(reminder.id, 10);

      expect(snoozed?.dueAt).toBe(NOW + 10 * 60_000);
      const rows = db.getAllSync<{ action: string }>('SELECT action FROM occurrences');
      expect(rows).toEqual([{ action: 'snoozed' }]);
    });

    it('renvoie null si le rappel n\u2019existe pas', async () => {
      expect(await service.snoozeReminder('inconnu', 10)).toBeNull();
    });
  });

  describe('suppression', () => {
    it('annule les notifications puis supprime le rappel', async () => {
      const reminder = await service.createReminder({ title: 'À supprimer', dueAt: NOW + 60_000 });

      const deleted = await service.deleteReminder(reminder.id);

      expect(deleted).toBe(true);
      expect(service.getReminder(reminder.id)).toBeNull();
      expect(scheduler.scheduled.size).toBe(0);
    });

    it('renvoie false si le rappel n\u2019existe pas', async () => {
      expect(await service.deleteReminder('inconnu')).toBe(false);
    });
  });

  describe('réconciliation', () => {
    it('évite les doublons quand deux écrans demandent une réconciliation en même temps', async () => {
      const reminder = await service.createReminder({ title: 'À venir', dueAt: NOW + 60_000 });
      scheduler.scheduled.clear();
      const list = jest.spyOn(scheduler, 'getAllScheduledIds');
      await Promise.all([service.reconcileNotifications(), service.reconcileNotifications()]);
      expect(list).toHaveBeenCalledTimes(1);
      expect(scheduler.scheduled.size).toBe(1);
      expect(service.getReminder(reminder.id)?.notificationIds).toHaveLength(1);
    });
    it('replanifie un rappel actif dont la notification a disparu', async () => {
      const reminder = await service.createReminder({ title: 'Perdu', dueAt: NOW + 60_000 });
      // Simulation d'une perte : on vide le scheduler sans passer par le service.
      scheduler.scheduled.clear();

      const report = await service.reconcileNotifications();

      expect(report.rescheduled).toBe(1);
      expect(report.cancelled).toBe(0);
      const reloaded = service.getReminder(reminder.id);
      expect(reloaded?.notificationIds).toHaveLength(1);
      expect(scheduler.scheduled.size).toBe(1);
    });

    it('annule une notification orpheline sans rappel', async () => {
      // Une notification programmée par le système mais absente de la base.
      const orphanId = 'notif-orphan';
      scheduler.scheduled.set(orphanId, NOW + 60_000);

      const report = await service.reconcileNotifications();

      expect(report.cancelled).toBe(1);
      expect(scheduler.scheduled.has(orphanId)).toBe(false);
    });

    it('annule les notifications d\u2019un rappel terminé et ne les replanifie pas', async () => {
      const reminder = await service.createReminder({ title: 'Terminé', dueAt: NOW + 60_000 });
      db.runSync('UPDATE reminders SET status = ?, notification_ids = ? WHERE id = ?', [
        'done',
        reminder.notificationIds[0] ?? "",
        reminder.id,
      ]);

      const report = await service.reconcileNotifications();

      expect(report.cancelled).toBe(1);
      expect(report.rescheduled).toBe(0);
      expect(scheduler.scheduled.size).toBe(0);
    });

    it('ne touche à rien quand la base et le système concordent', async () => {
      await service.createReminder({ title: 'Concordant', dueAt: NOW + 60_000 });

      const report = await service.reconcileNotifications();

      expect(report).toEqual({ cancelled: 0, rescheduled: 0 });
      expect(scheduler.scheduled.size).toBe(1);
    });
  });

  describe('listes', () => {
    it('sépare les rappels actifs des rappels terminés', async () => {
      const active = await service.createReminder({ title: 'Actif', dueAt: NOW + 60_000 });
      const finished = await service.createReminder({ title: 'Fini', dueAt: NOW + 120_000 });
      await service.completeReminder(finished.id);

      expect(service.listActive().map((r) => r.id)).toEqual([active.id]);
      expect(service.listDone().map((r) => r.id)).toEqual([finished.id]);
    });
  });
});

describe('restauration (Annuler)', () => {
  let db: ReturnType<typeof createTestDatabase>;
  let scheduler: ReturnType<typeof createFakeScheduler>;
  let service: ReminderService;

  beforeEach(() => {
    db = createTestDatabase();
    scheduler = createFakeScheduler();
    service = createReminderService({ db, scheduler, now: () => NOW });
  });

  it('restaure un rappel supprimé et replanifie sa notification', async () => {
    const reminder = await service.createReminder({ title: 'Supprimé', dueAt: NOW + 60_000 });
    await service.deleteReminder(reminder.id);
    expect(service.getReminder(reminder.id)).toBeNull();

    await service.restoreReminder(reminder, NOW);

    const restored = service.getReminder(reminder.id);
    expect(restored).not.toBeNull();
    expect(restored?.notificationIds).toHaveLength(1);
    expect(scheduler.scheduled.size).toBe(1);
  });

  it('restaure un rappel terminé : il redevient actif à sa date d\u2019origine', async () => {
    const reminder = await service.createReminder({ title: 'Terminé', dueAt: NOW + 60_000 });
    await service.completeReminder(reminder.id);

    await service.restoreReminder(reminder, NOW);

    const restored = service.getReminder(reminder.id);
    expect(restored?.status).toBe('active');
    expect(restored?.completedAt).toBeNull();
    expect(restored?.dueAt).toBe(reminder.dueAt);
    expect(restored?.notificationIds).toHaveLength(1);
  });

  it('efface les occurrences enregistrées depuis l\u2019action annulée', async () => {
    const reminder = await service.createReminder({
      title: 'Médicament',
      dueAt: NOW - 60_000,
      recurrence: 'daily',
    });
    await service.completeReminder(reminder.id);
    // L'occurrence « done » a été archivée par la complétion.
    expect(db.getAllSync('SELECT * FROM occurrences').length).toBe(1);

    await service.restoreReminder(reminder, NOW);

    expect(db.getAllSync('SELECT * FROM occurrences').length).toBe(0);
  });

  it('liste les catégories disponibles', () => {
    const categories = service.listCategories();
    expect(categories.map((c) => c.id).sort()).toEqual([
      'cat-autre',
      'cat-etudes',
      'cat-perso',
      'cat-sante',
      'cat-travail',
    ]);
  });
});
