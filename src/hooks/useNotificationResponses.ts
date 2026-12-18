import { useEffect, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';

import {
  NOTIFICATION_ACTIONS,
  type ReminderNotificationData,
} from '@/services/notificationService';
import { getReminderService, type ReminderService } from '@/services/reminderService';
import { useSettingsStore } from '@/store/settingsStore';

/**
 * Hooks de gestion des réponses aux notifications.
 * `useAppReminderService` charge le service une seule fois au démarrage ;
 * `useNotificationResponses` réagit aux touches sur les notifications :
 * action Terminé, action Reporter de 10 min, ou ouverture de l'écran d'alarme.
 */

/** Charge le service des rappels de l'application (une instance par mode). */
export function useAppReminderService(): ReminderService | null {
  // Le mode plein écran choisit le planificateur injecté (Expo ou Notifee).
  // Changer le réglage recharge le service, qui sera réconcilié juste après
  // par la bascule (hook `useFullScreenAlarm`).
  const fullScreenAlarm = useSettingsStore((state) => state.fullScreenAlarm);
  const [service, setService] = useState<ReminderService | null>(null);

  useEffect(() => {
    let cancelled = false;
    getReminderService(fullScreenAlarm)
      .then((loaded) => {
        if (!cancelled) {
          setService(loaded);
        }
        // Réconciliation au démarrage : la base reprogramme toute
        // notification que le système aurait perdue (redémarrage,
        // optimisation de batterie aggressive…). Les rappels ponctuels déjà
        // passés ne sont pas replanifiés (garde dans le scheduler).
        loaded.reconcileNotifications().catch(() => {
          // En cas d'échec, les rappels restent utilisables : la
          // réconciliation retentera au prochain démarrage.
        });
      })
      .catch(() => {
        // Le chargement échoue (base injoignable) : les écrans gèrent un
        // service null en affichant un état d'erreur, jamais un crash.
      });
    return () => {
      cancelled = true;
    };
  }, [fullScreenAlarm]);

  return service;
}

/** Extrait l'identifiant de rappel des données de la notification. */
function extractReminderId(data: unknown): string | null {
  if (typeof data === 'object' && data !== null && 'reminderId' in data) {
    const reminderId = (data as ReminderNotificationData).reminderId;
    if (typeof reminderId === 'string') {
      return reminderId;
    }
  }
  return null;
}

/**
 * Traite la dernière réponse à une notification :
 * - bouton « Terminé » : le rappel est complété (avec report au suivant
 *   s'il est répétitif) ;
 * - bouton « Reporter de 10 min » : le rappel est repoussé ;
 * - toucher sur la notification : ouverture de l'écran d'alarme, qui lira
 *   le message à voix haute.
 */
export function useNotificationResponses(service: ReminderService | null): void {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!response || !service) {
      return;
    }
    const data = response.notification.request.content.data;
    if (typeof data?.dailyRoute === 'string' && ['morning', 'evening', 'focus', 'places'].includes(data.dailyRoute)) {
      router.push({ pathname: '/daily', params: { view: data.dailyRoute } });
      return;
    }
    const reminderId = extractReminderId(response.notification.request.content.data);
    if (reminderId === null) {
      return;
    }
    const actionIdentifier = response.actionIdentifier;

    if (actionIdentifier === NOTIFICATION_ACTIONS.DONE) {
      service.completeReminder(reminderId).catch(() => {
        // Le rappel a peut-être été supprimé entre-temps : rien à afficher.
      });
      return;
    }
    if (actionIdentifier === NOTIFICATION_ACTIONS.SNOOZE_10) {
      service.snoozeReminder(reminderId, 10).catch(() => {
        // Idem : le rappel a peut-être été supprimé.
      });
      return;
    }
    // Toucher simple sur la notification : on ouvre l'écran d'alarme.
    router.push({ pathname: '/alarm/[id]', params: { id: reminderId } });
  }, [response, service, router]);
}
