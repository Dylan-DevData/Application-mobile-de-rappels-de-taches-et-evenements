import { useCallback, useState } from 'react';

import { switchAlarmMode } from '@/services/alarmModeService';
import { getReminderService } from '@/services/reminderService';
import { useSettingsStore } from '@/store/settingsStore';

/**
 * Hook de la bascule « Alarme plein écran » (écran Réglages).
 * La bascule n'est PAS un simple setter : il faut
 * 1. annuler toutes les notifications des deux planificateurs (Expo et
 *    Notifee) pour ne laisser aucun orphan ;
 * 2. enregistrer le réglage (persisté en SQLite, change le service utilisé
 *    par tous les écrans) ;
 * 3. réconcilier : replanifier tous les rappels actifs avec le nouveau
 *    planificateur.
 * Pendant l'opération, l'interrupteur est bloqué (`busy`) pour éviter les
 * doubles appuis.
 */
export function useFullScreenAlarm(): {
  enabled: boolean;
  busy: boolean;
  toggle: (next: boolean) => Promise<void>;
} {
  const enabled = useSettingsStore((state) => state.fullScreenAlarm);
  const setFullScreenAlarm = useSettingsStore((state) => state.setFullScreenAlarm);
  const [busy, setBusy] = useState(false);

  const toggle = useCallback(
    async (next: boolean) => {
      if (busy || next === enabled) {
        return;
      }
      setBusy(true);
      try {
        // 1. Nettoyage des deux systèmes, quoi qu'il arrive.
        await switchAlarmMode();
        // 2. Le réglage persisté pilote le planificateur utilisé partout.
        setFullScreenAlarm(next);
        // 3. Réconciliation avec le service du nouveau mode : la base SQLite
        //    reste la source de vérité, les notifications reprennent son état.
        const service = await getReminderService(next);
        await service.reconcileNotifications();
      } catch {
        // Un échec (base, module natif) laisse le réglage inchangé côté
        // interface si l'étape 2 n'a pas eu lieu ; on ne fait jamais planter
        // l'écran de réglages.
      } finally {
        setBusy(false);
      }
    },
    [busy, enabled, setFullScreenAlarm],
  );

  return { enabled, busy, toggle };
}
