import { useEffect } from 'react';
import notifee, { EventType } from '@notifee/react-native';
import { useRouter } from 'expo-router';

import type { ReminderNotificationData } from '@/services/notificationService';

/**
 * Navigation depuis les notifications Notifee (mode plein écran).
 * - au lancement à froid : `getInitialNotification` renvoie la notification
 *   qui a ouvert l'application (intention plein écran, écran verrouillé…) ;
 * - application déjà ouverte : événement PRESS en avant-plan.
 * Dans les deux cas on ouvre l'écran d'alarme `/alarm/[id]`, qui lira le
 * message à voix haute. Le mode Expo historique a son propre mécanisme
 * (`useNotificationResponses`) ; les deux sont branchés côte à côte et seul
 * celui du planificateur actif reçoit des événements.
 */
export function useNotifeeAlarmNavigation(): void {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    // Lancement à froid : la notification plein écran a démarré l'application.
    notifee
      .getInitialNotification()
      .then((initial) => {
        if (cancelled || initial === null) {
          return;
        }
        const reminderId = initial.notification.data?.reminderId;
        if (typeof reminderId === 'string') {
          router.push({ pathname: '/alarm/[id]', params: { id: reminderId } });
        }
      })
      .catch(() => {
        // Module natif indisponible ou notification illisible : l'utilisateur
        // peut toujours ouvrir le rappel depuis les listes.
      });

    // Application ouverte : toucher sur une notification Notifee.
    const unsubscribe = notifee.onForegroundEvent((event) => {
      if (event.type !== EventType.PRESS) {
        return;
      }
      const data = event.detail.notification?.data as
        | ReminderNotificationData
        | undefined;
      const reminderId = data?.reminderId;
      if (typeof reminderId === 'string') {
        router.push({ pathname: '/alarm/[id]', params: { id: reminderId } });
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [router]);
}
