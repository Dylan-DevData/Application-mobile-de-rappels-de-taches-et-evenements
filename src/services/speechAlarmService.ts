import { NativeModules, Platform } from 'react-native';

import { buildAlarmMessage } from '@/services/speechService';
import type { Reminder } from '@/domain/types';
import { useSettingsStore } from '@/store/settingsStore';

/**
 * Porte vers le module natif « SpeechAlarm » (Android) : programme un réveil
 * AlarmManager qui lit le message du rappel à voix haute AU MOMENT de la
 * notification, même application fermée — sans attendre un toucher.
 *
 * Le module est absent sur iOS ou si le code natif n'est pas compilé :
 * dans ce cas toutes les fonctions sont des no-ops silencieux, la
 * notification reste seule (comportement historique).
 */

/** Forme du module natif attendu côté Android. */
interface SpeechAlarmNativeModule {
  schedule(
    reminderId: string,
    timestamp: number,
    message: string,
    recurrence: 'none' | 'daily' | 'weekly' | 'monthly',
    weekday: number,
  ): Promise<boolean>;
  cancel(reminderId: string): Promise<boolean>;
  getStatus(): Promise<SpeechStatus>;
  testSpeech(delayMs: number): Promise<number>;
}

/** Résultat du diagnostic vocal natif ( getStatus() ). */
export interface SpeechStatus {
  /** Alarmes exactes accordées (voix à l'heure précise). */
  exactAlarms: boolean;
  /** Une voix française est installée sur le moteur TTS. */
  ttsFrench: boolean;
  /** Volume courant du flux alarme (0 = muet). */
  alarmVolume: number;
  /** Volume maximum du flux alarme. */
  alarmMaxVolume: number;
  /** Dernier déclenchement du réveil vocal (horodatage ms, 0 = jamais). */
  lastTriggerAt?: number;
  /** Dernière lecture vocale réussie (horodatage ms, 0 = jamais). */
  lastSpokeAt?: number;
  /** Dernier état du moteur vocal : triggered, tts_ok, spoke, tts_failed. */
  lastTtsStatus?: string;
}

/** Module natif réel, ou null si indisponible (iOS, tests, preview). */
const native: SpeechAlarmNativeModule | null =
  Platform.OS === 'android'
    ? ((NativeModules.SpeechAlarm as SpeechAlarmNativeModule | undefined) ?? null)
    : null;

/** Port abstrait, injectable dans les services et les tests. */
export interface SpeechAlarmPort {
  /** Programme la lecture vocale d'un rappel à son échéance. */
  scheduleForReminder(reminder: Reminder): void;
  /** Annule le réveil vocal d'un rappel (sans erreur s'il n'existe plus). */
  cancel(reminderId: string): void;
}

/** Implémentation réelle : no-op si le module natif est absent. */
export const nativeSpeechAlarm: SpeechAlarmPort = {
  scheduleForReminder(reminder) {
    if (native === null || reminder.dueAt === null) {
      return;
    }
    const settings = useSettingsStore.getState();
    // La voix reste un réglage : désactivée, aucune lecture programmée.
    if (!settings.voiceEnabled) {
      return;
    }
    const message = buildAlarmMessage(settings.profile, reminder.title);
    native
      .schedule(
        reminder.id,
        reminder.dueAt,
        message,
        reminder.recurrence,
        reminder.weekday ?? -1,
      )
      .catch(() => {
        // Le réveil vocal est un plus : en cas d'échec, la notification
        // reste programmée et l'utilisateur est prévenu visuellement.
      });
  },

  cancel(reminderId) {
    if (native === null) {
      return;
    }
    native.cancel(reminderId).catch(() => {
      // Rien à faire : l'annulation d'un réveil inexistant est sans effet.
    });
  },
};

/** Port qui ne fait rien (mode plein écran, tests). */
export const noopSpeechAlarm: SpeechAlarmPort = {
  scheduleForReminder() {},
  cancel() {},
};

/**
 * Diagnostic de la voix à l'heure du rappel : renvoie l'état des alarmes
 * exactes, de la voix française et du volume alarme, ou null si le module
 * natif est indisponible (iOS, tests, preview) ou en cas d'échec.
 */
export async function getSpeechStatus(): Promise<SpeechStatus | null> {
  if (native === null) {
    return null;
  }
  try {
    return await native.getStatus();
  } catch {
    return null;
  }
}

/**
 * Lance le test vocal : programme le réveil vocal réel (même récepteur qu'un
 * rappel) dans 5 secondes. Renvoie l'horodatage de déclenchement, ou null si
 * le module natif est indisponible ou en cas d'échec.
 */
export async function scheduleSpeechTest(delayMs = 5000): Promise<number | null> {
  if (native === null) {
    return null;
  }
  try {
    return await native.testSpeech(delayMs);
  } catch {
    return null;
  }
}
