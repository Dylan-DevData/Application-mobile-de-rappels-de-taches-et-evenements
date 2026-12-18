import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fr } from '@/i18n/fr';
import { impactLight, notifySuccess } from '@/utils/haptics';
import { useAppReminderService } from '@/hooks/useNotificationResponses';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import {
  buildAlarmMessage,
  speakAlarmMessage,
  stopSpeaking,
} from '@/services/speechService';
import { useSettingsStore } from '@/store/settingsStore';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';
import type { Reminder } from '@/domain/types';

/** Report « demain » : même heure, 24 heures plus tard. */
const SNOOZE_TOMORROW_MINUTES = 24 * 60;

/** Les trois reports proposés, avec leur durée en minutes. */
const SNOOZE_OPTIONS: { label: string; minutes: number }[] = [
  { label: fr.alarm.snooze10, minutes: 10 },
  { label: fr.alarm.snooze1h, minutes: 60 },
  { label: fr.alarm.snoozeTomorrow, minutes: SNOOZE_TOMORROW_MINUTES },
];

/**
 * Écran d'alarme : ouvert au toucher d'une notification (ou en premier plan).
 * Lit « {civilité} {prénom}, vous avez : {titre} » avec expo-speech, puis
 * propose de gros boutons : Terminé, Reporter (10 min / 1 h / demain) et
 * Répéter la lecture.
 *
 * Limite connue d'Expo (sans module natif) : la voix ne fonctionne que quand
 * l'application est ouverte, c'est-à-dire après le toucher de la notification.
 * L'écran reste utilisable sans son : le message est aussi affiché en clair.
 */
export default function AlarmScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const reminderId = typeof params.id === 'string' ? params.id : null;

  const reminderService = useAppReminderService();
  const profile = useSettingsStore((state) => state.profile);
  const voiceEnabled = useSettingsStore((state) => state.voiceEnabled);
  const speechRate = useSettingsStore((state) => state.speechRate);
  const fullScreenAlarm = useSettingsStore((state) => state.fullScreenAlarm);

  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Pulsation de l'icône d'alarme : légère dilation en boucle pour attirer
  // l'attention. Respect de « réduire les animations » : si l'option est
  // active, la boucle ne démarre pas et l'icône reste à l'échelle 1.
  const reduceMotion = useReduceMotion();
  const pulseValue = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseValue, {
          toValue: 1.12,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseValue, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => {
      pulse.stop();
    };
  }, [pulseValue, reduceMotion]);

  // Chargement du rappel depuis la base (via le service, jamais de SQL ici).
  useEffect(() => {
    if (!reminderService || reminderId === null) {
      return;
    }
    setLoading(true);
    const loaded = reminderService.getReminder(reminderId);
    setReminder(loaded);
    setLoading(false);
  }, [reminderService, reminderId]);

  /** Message qui sera lu et affiché : dépend du profil et du titre. */
  const message = reminder !== null ? buildAlarmMessage(profile, reminder.title) : null;

  // Lecture vocale au chargement du rappel, puis arrêt à la sortie de l'écran.
  // Si la voix est désactivée dans les réglages, le message reste affiché
  // en clair mais n'est pas parlé. En mode plein écran, le réveil natif
  // prononce déjà le message ; l'écran n'ajoute pas une seconde lecture.
  useEffect(() => {
    if (message !== null && voiceEnabled && !fullScreenAlarm) {
      speakAlarmMessage(message, { rate: speechRate });
    }
    return () => {
      stopSpeaking();
    };
  }, [message, voiceEnabled, speechRate, fullScreenAlarm]);

  /**
   * Effectue une action (terminer ou reporter) puis quitte l'écran d'alarme
   * vers la liste Aujourd'hui. Le bouton est désactivé pendant l'action pour
   * éviter les doubles appuis.
   */
  const runAction = useCallback(
    (action: () => Promise<unknown>) => {
      if (busy || !reminderService) {
        return;
      }
      setBusy(true);
      notifySuccess();
      action()
        .catch(() => {
          // Le rappel a pu être supprimé entre-temps : on quitte quand même.
        })
        .finally(() => {
          stopSpeaking();
          router.replace('/(tabs)/today');
        });
    },
    [busy, reminderService, router],
  );

  /** Termine le rappel (avec report au suivant s'il est répétitif). */
  const handleDone = useCallback(() => {
    if (reminderId === null) {
      return;
    }
    runAction(() => reminderService?.completeReminder(reminderId) ?? Promise.resolve());
  }, [reminderId, reminderService, runAction]);

  /** Reporte le rappel de la durée choisie. */
  const handleSnooze = useCallback(
    (minutes: number) => {
      if (reminderId === null) {
        return;
      }
      runAction(() => reminderService?.snoozeReminder(reminderId, minutes) ?? Promise.resolve());
    },
    [reminderId, reminderService, runAction],
  );

  /** Relit le message à voix haute (même vitesse que les réglages). */
  const handleRepeat = useCallback(() => {
    if (message === null || !voiceEnabled) {
      return;
    }
    impactLight();
    speakAlarmMessage(message, { rate: speechRate });
  }, [message, voiceEnabled, speechRate]);

  // États d'attente et d'erreur : jamais de crash silencieux.
  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={[styles.loading, { color: theme.textMuted }]}>{fr.alarm.loading}</Text>
      </SafeAreaView>
    );
  }

  if (reminder === null || message === null) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <Ionicons name="alert-circle-outline" size={48} color={theme.warning} />
        <Text style={[styles.notFound, { color: theme.text }]}>{fr.alarm.notFound}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        {/* Icône d'alarme pulsante (statique si « réduire les animations »),
            titre du rappel et message complet qui est lu. */}
        <Animated.View style={{ transform: [{ scale: pulseValue }] }}>
          <Ionicons name="alarm" size={64} color={theme.primary} />
        </Animated.View>
        <Text
          style={[styles.title, { color: theme.text }]}
          accessibilityRole="header"
        >
          {reminder.title}
        </Text>
        <Text style={[styles.message, { color: theme.textMuted }]}>{message}</Text>

        {/* Bouton principal : Terminé. */}
        <Pressable
          onPress={handleDone}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={fr.alarm.done}
          style={({ pressed }) => [
            styles.doneButton,
            { backgroundColor: theme.primary, opacity: busy || pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="checkmark-circle" size={28} color={theme.onPrimary} />
          <Text style={[styles.doneLabel, { color: theme.onPrimary }]}>{fr.alarm.done}</Text>
        </Pressable>

        {/* Reports : trois gros boutons côte à côte. */}
        <Text style={[styles.snoozeTitle, { color: theme.textMuted }]}>{fr.alarm.snoozeTitle}</Text>
        <View style={styles.snoozeRow}>
          {SNOOZE_OPTIONS.map((option) => (
            <Pressable
              key={option.label}
              onPress={() => handleSnooze(option.minutes)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`${fr.alarm.snoozeTitle} ${option.label}`}
              style={({ pressed }) => [
                styles.snoozeButton,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: busy || pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons name="time-outline" size={22} color={theme.primary} />
              <Text style={[styles.snoozeLabel, { color: theme.text }]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Relecture vocale du message. */}
        <Pressable
          onPress={handleRepeat}
          accessibilityRole="button"
          accessibilityLabel={fr.alarm.repeat}
          style={({ pressed }) => [
            styles.repeatButton,
            { borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="volume-high-outline" size={22} color={theme.primary} />
          <Text style={[styles.repeatLabel, { color: theme.primary }]}>{fr.alarm.repeat}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  loading: {
    fontSize: fs.md,
    textAlign: 'center',
    padding: spacing.lg,
  },
  notFound: {
    fontSize: fs.md,
    textAlign: 'center',
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  title: {
    fontSize: fs.xl,
    fontWeight: fw.bold,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  message: {
    fontSize: fs.md,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 64,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.xl,
    alignSelf: 'stretch',
  },
  doneLabel: {
    fontSize: fs.lg,
    fontWeight: fw.bold,
  },
  snoozeTitle: {
    fontSize: fs.sm,
    fontWeight: fw.semibold,
    textTransform: 'uppercase',
    marginTop: spacing.md,
  },
  snoozeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignSelf: 'stretch',
  },
  snoozeButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 64,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.sm,
  },
  snoozeLabel: {
    fontSize: fs.sm,
    fontWeight: fw.semibold,
  },
  repeatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  repeatLabel: {
    fontSize: fs.md,
    fontWeight: fw.semibold,
  },
});
