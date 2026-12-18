import notifee, {
  AndroidImportance,
  RepeatFrequency,
  TriggerType,
  type TimestampTrigger,
} from '@notifee/react-native';

import { nextOccurrence } from '@/domain/recurrence';
import { fr } from '@/i18n/fr';
import type { Reminder } from '@/domain/types';
import {
  type NotificationScheduler,
  type ReminderNotificationData,
} from '@/services/notificationService';

/**
 * Planificateur « alarme plein écran » au-dessus de @notifee/react-native.
 * Il implémente la même interface `NotificationScheduler` que le
 * planificateur Expo : le reste de l'application ne voit aucune différence,
 * c'est l'isolation demandée pour la phase 10. Différences concrètes :
 * - la notification est affichée en PLEIN ÉCRAN au-dessus de l'écran
 *   verrouillé (intention plein écran Android) ;
 * - les alarmes sont exactes (AlarmManager), moins sensibles à
 *   l'optimisation de batterie ;
 * - le toucher de la notification ouvre directement l'écran d'alarme.
 *
 * Choix assumé : en mode plein écran, les boutons d'action inline
 * (« Terminé » / « Reporter ») ne sont pas ajoutés sur la notification.
 * C'est l'écran d'alarme qui s'ouvre automatiquement et propose de gros
 * boutons, plus lisibles dans ce mode. Notifee peut faire des actions
 * inline, mais leur traitement en arrière-plan exigerait une tâche headless
 * et un point d'entrée personnalisé, pour un gain faible ici.
 */

/** Identifiant du canal Android plein écran (distinct du canal Expo). */
export const NOTIFEE_CHANNEL_ID = 'reminders-fullscreen';

/** Icône de notification : l'icône de l'application, générée par le prebuild. */
const SMALL_ICON = 'ic_launcher';

/**
 * Crée (ou met à jour) le canal Android plein écran. Idempotent : Android
 * conserve le canal si l'identifiant existe déjà ; l'appeler à chaque
 * programmation est donc sans risque et garantit qu'il existe.
 */
export async function setupNotifeeChannel(): Promise<void> {
  await notifee.createChannel({
    id: NOTIFEE_CHANNEL_ID,
    name: fr.notification.fullscreenChannelName,
    description: fr.notification.fullscreenChannelDescription,
    importance: AndroidImportance.HIGH,
    sound: 'default',
    vibration: true,
    vibrationPattern: [300, 300],
  });
}

/**
 * Construit le déclencheur Notifee d'un rappel.
 * Un rappel unique utilise une date précise ; un rappel répétitif part de la
 * prochaine occurrence (calculée par le domaine) avec une répétition native
 * quotidienne, hebdomadaire ou mensuelle. `now` est injecté pour que la
 * fonction soit testable avec une date de référence fixe.
 * Exporté pour les tests : c'est le cœur du mapping rappel → déclencheur.
 */
export function buildNotifeeTrigger(reminder: Reminder, now: number): TimestampTrigger {
  // L'appelant garantit une échéance avant de construire le déclencheur.
  const dueAt = reminder.dueAt as number;

  // Si l'échéance est passée (rappel modifié après coup), le domaine calcule
  // la prochaine occurrence ; sinon on garde l'échéance telle quelle.
  const timestamp =
    nextOccurrence(
      { recurrence: reminder.recurrence, weekday: reminder.weekday, dueAt },
      now,
    ) ?? dueAt;

  const trigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp,
    // Alarmes exactes : essentiel pour un réveil fiable. Nécessite la
    // permission SCHEDULE_EXACT_ALARM (déclarée dans le manifeste).
    alarmManager: true,
  };

  switch (reminder.recurrence) {
    case 'daily':
      trigger.repeatFrequency = RepeatFrequency.DAILY;
      break;
    case 'weekly':
      trigger.repeatFrequency = RepeatFrequency.WEEKLY;
      break;
    case 'monthly':
      // Notifee n'a pas de répétition mensuelle native : on programme la
      // prochaine occurrence à date fixe. Les suivantes sont replanifiées
      // par le service (à la complétion) et par la réconciliation au
      // démarrage de l'application — la base SQLite reste la source de
      // vérité, comme pour les rappels uniques.
      break;
    case 'none':
      break;
  }

  return trigger;
}

/** Implémentation `NotificationScheduler` au-dessus de Notifee. */
export const notifeeNotificationScheduler: NotificationScheduler = {
  async schedule(reminder) {
    if (reminder.dueAt === null) {
      return null;
    }
    // Symétrique du planificateur Expo : un rappel ponctuel déjà passé n'a
    // plus rien à annoncer (sinon une alarme immédiate erronée).
    if (reminder.recurrence === 'none' && reminder.dueAt <= Date.now()) {
      return null;
    }
    // Le canal est créé à chaque programmation : opération idempotente.
    await setupNotifeeChannel();
    // On réutilise l'identifiant du rappel : une seule notification par
    // rappel, et la réconciliation fonctionne à l'identique.
    const notificationId = reminder.id;
    await notifee.createTriggerNotification(
      {
        id: notificationId,
        title: reminder.title,
        body: fr.notification.body,
        data: { reminderId: reminder.id } satisfies ReminderNotificationData,
        android: {
          channelId: NOTIFEE_CHANNEL_ID,
          smallIcon: SMALL_ICON,
          // Le toucher lance l'activité principale : le layout racine écoute
          // l'événement et ouvre l'écran d'alarme /alarm/[id].
          pressAction: { id: 'default', launchActivity: 'default' },
          // Intention plein écran : c'est tout l'intérêt de ce planificateur.
          fullScreenAction: { id: 'default', launchActivity: 'default' },
        },
      },
      buildNotifeeTrigger(reminder, Date.now()),
    );
    return notificationId;
  },

  async cancel(notificationId) {
    await notifee.cancelTriggerNotification(notificationId);
  },

  async getAllScheduledIds() {
    return notifee.getTriggerNotificationIds();
  },

  /**
   * Annule TOUT ce que Notifee a programmé ou affiche. Utilisé par la
   * bascule du mode plein écran pour ne laisser aucun orphan derrière soi.
   */
  async cancelEverything() {
    const ids = await notifee.getTriggerNotificationIds();
    await Promise.allSettled(ids.map((id) => notifee.cancelTriggerNotification(id)));
    // Retire aussi les notifications déjà affichées (ex. notification
    // encore visible après une alarme passée).
    await notifee.cancelAllNotifications();
  },
};
