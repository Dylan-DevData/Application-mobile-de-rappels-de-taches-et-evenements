import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';

import { fr } from '@/i18n/fr';
import type { Reminder } from '@/domain/types';

/**
 * Service de notifications : unique couche qui parle à `expo-notifications`.
 * Il est caché derrière l'interface `NotificationScheduler` pour que le reste
 * de l'application (et les tests) puisse utiliser une simulation.
 */

/** Identifiant du canal Android des rappels. */
export const NOTIFICATION_CHANNEL_ID = 'reminders';
/** Les notifications complémentaires appartiennent à Mr Robot. */
const DAILY_PREFIX = 'mrrobot-daily:';

/** Identifiant de la catégorie de notification (boutons d'action). */
export const NOTIFICATION_CATEGORY_ID = 'REMINDER';

/** Identifiants des actions disponibles sur la notification. */
export const NOTIFICATION_ACTIONS = {
  /** Marquer le rappel comme terminé. */
  DONE: 'DONE',
  /** Reporter le rappel de 10 minutes. */
  SNOOZE_10: 'SNOOZE_10',
} as const;

/** Contenu embarqué dans chaque notification de rappel. */
export interface ReminderNotificationData {
  reminderId: string;
}

/** Notification programmée, réduite à ce dont la réconciliation a besoin. */
export interface ScheduledNotificationInfo {
  id: string;
}

/**
 * Porte minimaliste vers expo-notifications, injectable dans les services.
 * Toutes les méthodes sont asynchrones : les appels natifs le sont.
 */
export interface NotificationScheduler {
  /**
   * Programme la notification d'un rappel à sa date d'échéance.
   * Renvoie l'identifiant de la notification, ou null si le rappel n'a pas
   * de date (rien à programmer).
   */
  schedule(reminder: Reminder): Promise<string | null>;
  /** Annule une notification programmée (sans erreur si elle n'existe plus). */
  cancel(notificationId: string): Promise<void>;
  /** Liste les identifiants de toutes les notifications actuellement programmées. */
  getAllScheduledIds(): Promise<string[]>;
  /**
   * Annule TOUT ce que ce planificateur a programmé ou affiche. Optionnel :
   * utilisé uniquement par la bascule du mode plein écran (phase 10), qui
   * nettoie les deux systèmes pour ne laisser aucune notification orpheline.
   */
  cancelEverything?(): Promise<void>;
}

/** Construit le contenu de la notification d'un rappel. */
function buildContent(reminder: Reminder): Notifications.NotificationContentInput {
  return {
    title: reminder.title,
    body: fr.notification.body,
    // Sur Android le son est géré par le canal ; on le garde pour iOS.
    sound: 'default',
    categoryIdentifier: NOTIFICATION_CATEGORY_ID,
    data: { reminderId: reminder.id } satisfies ReminderNotificationData,
  };
}

/**
 * Construit le déclencheur d'un rappel.
 * Un rappel unique utilise un déclencheur à date précise ; un rappel répétitif
 * utilise un déclencheur natif répétitif (quotidien, hebdomadaire ou mensuel),
 * plus fiable et plus économe en batterie que reprogrammer à chaque fois.
 * Exporté pour les tests : le mapping rappel → déclencheur est le cœur du service.
 */
export function buildTrigger(reminder: Reminder): Notifications.SchedulableNotificationTriggerInput {
  // L'appelant garantit une échéance avant de construire le déclencheur.
  const dueAt = reminder.dueAt as number;
  const date = new Date(dueAt);

  switch (reminder.recurrence) {
    case 'daily':
      return {
        type: SchedulableTriggerInputTypes.DAILY,
        channelId: NOTIFICATION_CHANNEL_ID,
        hour: date.getHours(),
        minute: date.getMinutes(),
      };
    case 'weekly':
      // Le domaine stocke déjà le jour en convention Expo (1 = dimanche).
      return {
        type: SchedulableTriggerInputTypes.WEEKLY,
        channelId: NOTIFICATION_CHANNEL_ID,
        weekday: reminder.weekday ?? date.getDay() + 1,
        hour: date.getHours(),
        minute: date.getMinutes(),
      };
    case 'monthly':
      // `day` est le quantième du mois (1-31), comme `Date.getDate()`.
      return {
        type: SchedulableTriggerInputTypes.MONTHLY,
        channelId: NOTIFICATION_CHANNEL_ID,
        day: date.getDate(),
        hour: date.getHours(),
        minute: date.getMinutes(),
      };
    case 'none':
      return {
        type: SchedulableTriggerInputTypes.DATE,
        channelId: NOTIFICATION_CHANNEL_ID,
        date: dueAt,
      };
  }
}

/** Implémentation réelle de `NotificationScheduler` au-dessus d'expo-notifications. */
export const expoNotificationScheduler: NotificationScheduler = {
  async schedule(reminder) {
    if (reminder.dueAt === null) {
      return null;
    }
    // Un rappel ponctuel déjà passé n'a plus rien à annoncer : programmer
    // une notification à une date passée déclencherait une alerte immédiate
    // et erronée (notamment à la réconciliation au démarrage).
    if (reminder.recurrence === 'none' && reminder.dueAt <= Date.now()) {
      return null;
    }
    const id = await Notifications.scheduleNotificationAsync({
      content: buildContent(reminder),
      trigger: buildTrigger(reminder),
    });
    return id;
  },

  async cancel(notificationId) {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  },

  async getAllScheduledIds() {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return scheduled.map((notification) => notification.identifier).filter((id) => !id.startsWith(DAILY_PREFIX));
  },

  /** Annule tout : programmé et affiché (utilisé par la bascule de mode). */
  async cancelEverything() {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.allSettled(
      scheduled.filter((notification) => !notification.identifier.startsWith(DAILY_PREFIX)).map((notification) =>
        Notifications.cancelScheduledNotificationAsync(notification.identifier),
      ),
    );
  },
};

/**
 * Démontre les notifications au premier plan : sur Android, sans ce réglage,
 * rien ne s'affiche tant que l'application est ouverte.
 */
export function configureForegroundHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async (): Promise<Notifications.NotificationBehavior> => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Crée le canal Android (importance maximale : plein écran, son, vibration)
 * et la catégorie de notification avec les actions Terminé / Reporter.
 * À appeler une fois au démarrage de l'application. Sans effet sur iOS,
 * qui ne connaît pas les canaux.
 */
export async function setupAndroidChannelAndCategory(): Promise<void> {
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
    name: fr.notification.channelName,
    description: fr.notification.channelDescription,
    importance: AndroidImportance.MAX,
    sound: 'default',
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORY_ID, [
    { identifier: NOTIFICATION_ACTIONS.DONE, buttonTitle: fr.notification.actionDone },
    { identifier: NOTIFICATION_ACTIONS.SNOOZE_10, buttonTitle: fr.notification.actionSnooze10 },
  ]);
}

/**
 * Demande la permission d'afficher des notifications.
 * Renvoie true si la permission est accordée (déjà acquise ou acceptée).
 */
export async function requestNotificationPermission(): Promise<boolean> {
  const settings = await Notifications.requestPermissionsAsync();
  return (
    settings.granted ||
    (settings.ios?.status === Notifications.IosAuthorizationStatus.AUTHORIZED) ||
    (settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL)
  );
}
