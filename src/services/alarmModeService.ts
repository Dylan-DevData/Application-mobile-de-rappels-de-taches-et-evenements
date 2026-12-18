import { expoNotificationScheduler, type NotificationScheduler } from '@/services/notificationService';
import { notifeeNotificationScheduler } from '@/services/notifeeScheduler';

/**
 * Service de bascule du mode d'alarme (phase 10).
 * Le mode plein écran (Notifee) est derrière la même interface
 * `NotificationScheduler` que le mode Expo : le reste de l'application ne
 * change jamais de code, seul le planificateur injecté diffère.
 */

/**
 * Renvoie le planificateur correspondant au mode choisi.
 * - plein écran désactivé (défaut) : planificateur Expo historique ;
 * - plein écran activé : planificateur Notifee (intention plein écran,
 *   alarmes exactes).
 */
export function createSchedulerForMode(fullScreen: boolean): NotificationScheduler {
  return fullScreen ? notifeeNotificationScheduler : expoNotificationScheduler;
}

/**
 * Bascule du mode d'alarme : annule TOUT ce que les deux planificateurs ont
 * programmé ou affiché. La réconciliation (déclenchée juste après par le
 * hook de réglages) replanifie alors tous les rappels actifs avec le
 * nouveau planificateur, sans laisser d'orphelin dans l'ancien système.
 */
export async function switchAlarmMode(): Promise<void> {
  // Chaque appel est protégé : un échec d'un côté ne doit pas empêcher
  // le nettoyage de l'autre.
  await expoNotificationScheduler.cancelEverything?.().catch(() => {
    // Notifications Expo inaccessibles : la réconciliation corrigera.
  });
  await notifeeNotificationScheduler.cancelEverything?.().catch(() => {
    // Idem côté Notifee.
  });
}
