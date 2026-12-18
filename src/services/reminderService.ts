import type { SQLiteDatabase } from 'expo-sqlite';

import { nextOccurrence } from '@/domain/recurrence';
import type { Reminder, OccurrenceAction, Category } from '@/domain/types';
import { createCategoryRepository } from '@/repositories/categoryRepository';
import { createOccurrenceRepository, type OccurrenceRepository } from '@/repositories/occurrenceRepository';
import { createReminderRepository, type ReminderRepository } from '@/repositories/reminderRepository';
import { createId } from '@/utils/ids';
import { getDatabase } from '@/db/client';
import type { NotificationScheduler } from './notificationService';
import { createSchedulerForMode } from './alarmModeService';
import { nativeSpeechAlarm, noopSpeechAlarm, type SpeechAlarmPort } from './speechAlarmService';
import { createDailyDataService } from './dailyDataService';
import { cancelFollowUps, scheduleFollowUps } from './dailyNotificationService';

/**
 * Service des rappels : orchestration entre la base de données et les
 * notifications. C'est le SEUL module autorisé à appeler le scheduler de
 * notifications. La base SQLite reste la source de vérité : à chaque
 * démarrage, `reconcileNotifications()` corrige les écarts.
 */

/** Dépendances injectées du service (base + scheduler + réveil vocal + horloge). */
export interface ReminderServiceDeps {
  db: SQLiteDatabase;
  scheduler: NotificationScheduler;
  /**
   * Réveil vocal natif : lit le message à voix haute à l'heure de la
   * notification, même application fermée. Désactivable (mode plein écran,
   * tests) en injectant `noopSpeechAlarm`.
   */
  speechAlarm?: SpeechAlarmPort;
  /** Horloge injectable pour les tests ; Date.now en production. */
  now?: () => number;
  followUps?: { cancel(id: string): Promise<void>; schedule(reminder: Reminder): Promise<void> };
}

/** Bilan d'une réconciliation, pour l'affichage ou les tests. */
export interface ReconcileReport {
  /** Notifications annulées (orphelines ou rappel inactif). */
  cancelled: number;
  /** Notifications reprogrammées (manquantes dans le système). */
  rescheduled: number;
}

/** Données nécessaires à la création d'un rappel. */
export interface CreateReminderInput {
  title: string;
  notes?: string | null;
  dueAt?: number | null;
  hasTime?: boolean;
  recurrence?: Reminder['recurrence'];
  weekday?: number | null;
  priority?: Reminder['priority'];
  categoryId?: string | null;
}

/**
 * Un rappel actif doit-il avoir une notification programmée ?
 * Un rappel sans date n'a rien à programmer ; un rappel terminé non plus.
 */
function shouldBeScheduled(reminder: Reminder): boolean {
  return reminder.status === 'active' && reminder.dueAt !== null;
}

/** Annule silencieusement toutes les notifications d'un rappel. */
async function cancelAll(scheduler: NotificationScheduler, ids: string[]): Promise<number> {
  let cancelled = 0;
  for (const id of ids) {
    try {
      await scheduler.cancel(id);
      cancelled += 1;
    } catch {
      // La notification n'existe déjà plus : ce n'est pas une erreur pour
      // l'utilisateur, la réconciliation repartira de la base au démarrage.
    }
  }
  return cancelled;
}

/** Crée le service des rappels sur les dépendances fournies. */
export function createReminderService(deps: ReminderServiceDeps) {
  const { db, scheduler, speechAlarm = noopSpeechAlarm } = deps;
  const followUps = deps.followUps ?? { cancel: async () => undefined, schedule: async () => undefined };
  const now = deps.now ?? (() => Date.now());
  const reminders: ReminderRepository = createReminderRepository(db);
  const occurrences: OccurrenceRepository = createOccurrenceRepository(db);
  const categories = createCategoryRepository(db);

  /**
   * Programme la notification d'un rappel et enregistre son identifiant en
   * base. Si le rappel n'a pas de date, les anciennes notifications sont
   * annulées et la liste vidée.
   */
  async function scheduleReminderNotification(reminder: Reminder): Promise<void> {
    // Le réveil vocal suit le cycle de la notification : annulé puis
    // reprogrammé exactement comme elle.
    speechAlarm.cancel(reminder.id);
    await followUps.cancel(reminder.id);
    if (!shouldBeScheduled(reminder)) {
      await cancelAll(scheduler, reminder.notificationIds);
      if (reminder.notificationIds.length > 0) {
        reminders.setNotificationIds(reminder.id, [], now());
      }
      return;
    }
    // On repart de zéro : annuler avant de programmer évite les doublons.
    await cancelAll(scheduler, reminder.notificationIds);
    const notificationId = await scheduler.schedule(reminder);
    const ids = notificationId !== null ? [notificationId] : [];
    reminders.setNotificationIds(reminder.id, ids, now());
    // La voix part avec la notification : uniquement si la notification a
    // bien été programmée (échéance future).
    if (notificationId !== null) {
      speechAlarm.scheduleForReminder(reminder);
      await followUps.schedule(reminder);
    }
  }

  /**
   * Enregistre une occurrence dans l'historique (rappel répétitif terminé,
   * reporté, ou manqué détecté au démarrage).
   */
  function recordOccurrence(reminder: Reminder, action: OccurrenceAction, scheduledFor: number): void {
    occurrences.create({
      id: createId(),
      reminderId: reminder.id,
      scheduledFor,
      action,
      actedAt: now(),
    });
  }

  /** Crée un rappel : enregistrement en base puis programmation de la notification. */
  async function createReminder(input: CreateReminderInput): Promise<Reminder> {
    const timestamp = now();
    const reminder: Reminder = {
      id: createId(),
      title: input.title,
      notes: input.notes ?? null,
      dueAt: input.dueAt ?? null,
      hasTime: input.hasTime ?? (input.dueAt !== undefined && input.dueAt !== null),
      recurrence: input.recurrence ?? 'none',
      weekday: input.weekday ?? null,
      priority: input.priority ?? 'normal',
      categoryId: input.categoryId ?? null,
      status: 'active',
      notificationIds: [],
      createdAt: timestamp,
      updatedAt: timestamp,
      completedAt: null,
    };
    reminders.create(reminder);
    await scheduleReminderNotification(reminder);
    return reminders.getById(reminder.id) ?? reminder;
  }

  /**
   * Met à jour un rappel existant : annule les notifications obsolètes puis
   * reprogramme. Renvoie null si le rappel n'existe pas.
   */
  async function updateReminder(reminder: Reminder): Promise<Reminder | null> {
    const existing = reminders.getById(reminder.id);
    if (!existing) {
      return null;
    }
    const updated: Reminder = { ...reminder, updatedAt: now() };
    reminders.update(updated);
    await scheduleReminderNotification(updated);
    return reminders.getById(reminder.id) ?? updated;
  }

  /**
   * Marque un rappel comme terminé.
   * Rappel unique : statut 'done', notifications annulées.
   * Rappel répétitif : l'occurrence passée est archivée dans l'historique et
   * la prochaine occurrence est calculée puis programmée ; le rappel reste
   * actif pour ne pas disparaître des listes.
   */
  async function completeReminder(id: string): Promise<Reminder | null> {
    const reminder = reminders.getById(id);
    if (!reminder) {
      return null;
    }
    const timestamp = now();
    await cancelAll(scheduler, reminder.notificationIds);
    speechAlarm.cancel(reminder.id);
    await followUps.cancel(reminder.id);

    if (reminder.recurrence === 'none') {
      reminders.setStatus(id, 'done', timestamp);
      reminders.setNotificationIds(id, [], timestamp);
      recordOccurrence(reminder, 'done', reminder.dueAt ?? timestamp);
      return reminders.getById(id);
    }

    // Rappel répétitif : on archive l'occurrence passée puis on avance.
    recordOccurrence(reminder, 'done', reminder.dueAt ?? timestamp);
    const nextDueAt = nextOccurrence(
      { recurrence: reminder.recurrence, weekday: reminder.weekday, dueAt: reminder.dueAt ?? timestamp },
      timestamp,
    );
    reminders.setNotificationIds(id, [], timestamp);
    if (nextDueAt === null) {
      reminders.setStatus(id, 'done', timestamp);
      return reminders.getById(id);
    }
    return updateReminder({ ...reminder, dueAt: nextDueAt, notificationIds: [], completedAt: null });
  }

  /**
   * Reporte un rappel de `minutes` à partir de maintenant.
   * Pour un rappel répétitif, la notification répétitive est annulée et
   * remplacée par une alerte ponctuelle ; à la complétion suivante, le calcul
   * de récurrence reprendra depuis ce nouveau point d'ancrage.
   */
  async function snoozeReminder(id: string, minutes: number): Promise<Reminder | null> {
    const reminder = reminders.getById(id);
    if (!reminder) {
      return null;
    }
    const timestamp = now();
    if (reminder.recurrence !== 'none' && reminder.dueAt !== null) {
      recordOccurrence(reminder, 'snoozed', reminder.dueAt);
    }
    return updateReminder({
      ...reminder,
      dueAt: timestamp + minutes * 60_000,
      // Un report est toujours à une heure précise.
      hasTime: true,
      notificationIds: reminder.notificationIds,
      completedAt: null,
    });
  }

  /**
   * Supprime un rappel : annulation des notifications puis suppression en
   * base (les occurrences partent en cascade).
   */
  async function deleteReminder(id: string): Promise<boolean> {
    const reminder = reminders.getById(id);
    if (!reminder) {
      return false;
    }
    await cancelAll(scheduler, reminder.notificationIds);
    speechAlarm.cancel(reminder.id);
    await followUps.cancel(reminder.id);
    reminders.remove(id);
    return true;
  }

  /** Liste les rappels actifs. */
  function listActive(): Reminder[] {
    return reminders.list({ status: 'active' });
  }

  /** Met les réveils vocaux existants en accord avec le réglage de voix. */
  function syncVoiceAlarms(enabled: boolean): void {
    for (const reminder of listActive()) {
      speechAlarm.cancel(reminder.id);
      if (!enabled || reminder.dueAt === null || reminder.notificationIds.length === 0) {
        continue;
      }
      const dueAt = reminder.recurrence === 'none'
        ? reminder.dueAt
        : nextOccurrence({ recurrence: reminder.recurrence, weekday: reminder.weekday, dueAt: reminder.dueAt }, now());
      if (dueAt !== null && dueAt > now()) {
        speechAlarm.scheduleForReminder({ ...reminder, dueAt });
      }
    }
  }

  async function syncFollowUps(): Promise<void> {
    for (const reminder of listActive()) await followUps.schedule(reminder);
  }

  /** Liste les rappels terminés (historique). */
  function listDone(): Reminder[] {
    return reminders.list({ status: 'done' });
  }

  /** Renvoie un rappel par son identifiant. */
  function getReminder(id: string): Reminder | null {
    return reminders.getById(id);
  }

  /**
   * Réconcilie les notifications programmées avec la base de données.
   * La base est la source de vérité :
   * - un rappel actif avec une date doit avoir exactement une notification ;
   * - une notification sans rappel (orpheline) est annulée ;
   * - un rappel inactif ne doit plus avoir de notification.
   * À appeler au démarrage de l'application.
   */
  async function performReconciliation(): Promise<ReconcileReport> {
    const report: ReconcileReport = { cancelled: 0, rescheduled: 0 };
    const scheduledIds = new Set(await scheduler.getAllScheduledIds());
    const allReminders = reminders.list();

    // Identifiants référencés par la base : tout le reste est orphelin.
    const referencedIds = new Set<string>();
    for (const reminder of allReminders) {
      for (const id of reminder.notificationIds) {
        referencedIds.add(id);
      }
    }
    for (const id of scheduledIds) {
      if (!referencedIds.has(id)) {
        try {
          await scheduler.cancel(id);
          report.cancelled += 1;
        } catch {
          // Déjà partie : rien à faire.
        }
      }
    }

    for (const reminder of allReminders) {
      const validIds = reminder.notificationIds.filter((id) => scheduledIds.has(id));
      const missing = shouldBeScheduled(reminder) && validIds.length === 0;

      if (validIds.length !== reminder.notificationIds.length) {
        // On nettoie la base : seuls les identifiants réellement programmés
        // restent valables, le reste est annulé côté système puis retiré.
        for (const id of reminder.notificationIds) {
          if (!scheduledIds.has(id)) {
            try {
              await scheduler.cancel(id);
              report.cancelled += 1;
            } catch {
              // Déjà partie : rien à faire.
            }
          }
        }
      }

      if (missing) {
        // Une notification ponctuelle déjà délivrée a disparu normalement.
        // Ses relances futures doivent rester programmées.
        if (reminder.recurrence === 'none' && reminder.dueAt !== null && reminder.dueAt <= now()) {
          if (reminder.notificationIds.length) reminders.setNotificationIds(reminder.id, [], now());
          continue;
        }
        // Notification manquante : on replanifie depuis la base.
        await scheduleReminderNotification({ ...reminder, notificationIds: [] });
        report.rescheduled += 1;
      } else if (validIds.length !== reminder.notificationIds.length) {
        reminders.setNotificationIds(reminder.id, validIds, now());
      }
    }
    return report;
  }

  // Plusieurs écrans peuvent charger le même service simultanément : une
  // seule réconciliation à la fois évite les notifications en double.
  let reconciliation: Promise<ReconcileReport> | null = null;
  async function reconcileNotifications(): Promise<ReconcileReport> {
    if (reconciliation) return reconciliation;
    const pending = performReconciliation();
    reconciliation = pending;
    try { return await pending; } finally { if (reconciliation === pending) reconciliation = null; }
  }

  /**
   * Restaure un rappel d'après un instantané pris avant une action
   * (utilisé par le bouton « Annuler » des listes) :
   * - recrée la ligne s'il avait été supprimé ;
   * - efface les occurrences enregistrées depuis l'action ;
   * - reprogramme la notification conformément à l'instantané.
   */
  async function restoreReminder(snapshot: Reminder, actedFrom: number): Promise<void> {
    occurrences.removeByReminderSince(snapshot.id, actedFrom);
    const existing = reminders.getById(snapshot.id);
    if (existing) {
      reminders.update({ ...snapshot, updatedAt: now() });
    } else {
      reminders.create({ ...snapshot, updatedAt: now() });
    }
    await scheduleReminderNotification({ ...snapshot, updatedAt: now() });
  }

  /** Liste les catégories disponibles (pour les filtres et les cartes). */
  function listCategories(): Category[] {
    return categories.list();
  }

  return {
    createReminder,
    updateReminder,
    completeReminder,
    snoozeReminder,
    deleteReminder,
    restoreReminder,
    listActive,
    syncVoiceAlarms,
    syncFollowUps,
    listDone,
    listCategories,
    getReminder,
    reconcileNotifications,
  };
}

/** Type public du service des rappels. */
export type ReminderService = ReturnType<typeof createReminderService>;

/** Instances par mode (plein écran activé ou non) : une par clé. */
const serviceInstances = new Map<boolean, ReminderService>();
const loadingInstances = new Map<boolean, Promise<ReminderService>>();

/**
 * Renvoie l'instance du service des rappels pour le mode d'alarme demandé.
 * Sans argument : mode Expo historique. Avec `fullScreen` : le planificateur
 * plein écran (Notifee) est injecté à la place, même interface. Chaque mode
 * a son instance (le planificateur est figé à la création) ; la base est
 * partagée.
 */
export async function getReminderService(fullScreen = false): Promise<ReminderService> {
  const existing = serviceInstances.get(fullScreen);
  if (existing) {
    return existing;
  }
  const loading = loadingInstances.get(fullScreen);
  if (loading) return loading;
  const pending = (async () => {
    const db = await getDatabase();
    const instance = createReminderService({
    db,
    scheduler: createSchedulerForMode(fullScreen),
    // Le réveil natif est conservé dans les deux modes : une notification
    // plein écran peut être affichée sans ouvrir l'écran d'alarme. Dans ce
    // cas, seul le TTS natif garantit que le rappel soit prononcé.
    speechAlarm: nativeSpeechAlarm,
    followUps: {
      cancel: cancelFollowUps,
      schedule: (reminder) => scheduleFollowUps(reminder, createDailyDataService(db).read().routines),
    },
    });
    serviceInstances.set(fullScreen, instance);
    return instance;
  })();
  loadingInstances.set(fullScreen, pending);
  try { return await pending; } finally { if (loadingInstances.get(fullScreen) === pending) loadingInstances.delete(fullScreen); }
}
