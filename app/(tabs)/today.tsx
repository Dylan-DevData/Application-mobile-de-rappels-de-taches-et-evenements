import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { ReminderSectionList } from '@/components/ReminderSectionList';
import { UndoSnackbar } from '@/components/UndoSnackbar';
import { groupReminders, type ReminderGroupKey } from '@/domain/grouping';
import { buildAssistantWelcome, findConflicts, overdueItems, todayItems } from '@/domain/assistantInsights';
import { useReminders } from '@/hooks/useReminders';
import { fr } from '@/i18n/fr';
import { appIcons } from '@/theme/icons';
import { useAppTheme } from '@/theme/useAppTheme';
import { useSettingsStore } from '@/store/settingsStore';
import { speakAlarmMessage } from '@/services/speechService';
import { formatTime } from '@/utils/dates';
import { Ionicons } from '@expo/vector-icons';

let greetedThisLaunch = false;

/** Groupes affichés dans l'onglet Aujourd'hui : retards + journée en cours. */
const TODAY_GROUP_KEYS: ReadonlySet<ReminderGroupKey> = new Set(['overdue', 'today']);

/**
 * Onglet « Aujourd'hui » : rappels en retard et du jour, balayables pour
 * terminer ou supprimer, avec barre d'annulation.
 */
export default function TodayScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { reminders, categoriesById, loading, pendingUndo, complete, remove, undo, dismissUndo } =
    useReminders('active');
  const [now] = useState(() => new Date());
  const [showMoreSuggestions, setShowMoreSuggestions] = useState(false);
  const profile = useSettingsStore((state) => state.profile);
  const tone = useSettingsStore((state) => state.assistantTone);
  const settingsLoaded = useSettingsStore((state) => state.settingsLoaded);
  const onboarded = useSettingsStore((state) => state.onboarded);
  const currentTime = Date.now();
  const items = todayItems(reminders, currentTime);
  const welcome = buildAssistantWelcome(profile.firstName, items, currentTime, tone);
  const conflict = findConflicts(items, currentTime)[0];
  const overdue = overdueItems(reminders, currentTime)[0];
  const movableConflict = conflict?.find((item) => item.reminder.recurrence === 'none');

  useEffect(() => {
    if (loading || !settingsLoaded || !onboarded || greetedThisLaunch) return;
    greetedThisLaunch = true;
    const settings = useSettingsStore.getState();
    if (settings.voiceEnabled) {
      speakAlarmMessage(welcome, { rate: settings.speechRate, voice: settings.assistantVoice });
    }
  }, [loading, settingsLoaded, onboarded, welcome]);

  // On ne garde que les groupes du jour ; `now` est figé au montage pour un
  // rendu stable, et l'écran se recharge à chaque focus via le hook.
  const visibleGroups = useMemo(
    () => groupReminders(reminders, now).filter((group) => TODAY_GROUP_KEYS.has(group.key)),
    [reminders, now],
  );

  const openReminder = useCallback(
    (reminder: { id: string }) => {
      router.push(`/reminder/${reminder.id}`);
    },
    [router],
  );

  const header = (
    <View style={styles.header}>
      <Text style={[styles.eyebrow, { color: theme.primary }]}>TON ESPACE · MR ROBOT</Text>
      <Text style={[styles.heading, { color: theme.text }]}>Aujourd’hui</Text>
      <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.heroHeading}>
          <View style={[styles.heroIcon, { backgroundColor: theme.primaryMuted }]}>
            <Ionicons name="sparkles" size={20} color={theme.primary} />
          </View>
          <Text style={[styles.heroLabel, { color: theme.textMuted }]}>UN MOMENT AVEC MR ROBOT</Text>
        </View>
        <Text style={[styles.welcome, { color: theme.text }]}>{welcome}</Text>
        <Pressable onPress={() => router.push('/assistant')} accessibilityRole="button"
          accessibilityLabel={fr.assistant.open} style={[styles.assistantButton, { backgroundColor: theme.primary }]}>
          <Ionicons name="mic-outline" size={18} color={theme.onPrimary} />
          <Text style={[styles.assistantButtonText, { color: theme.onPrimary }]}>{fr.assistant.open}</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/daily')} accessibilityRole="button"
          accessibilityLabel="Ouvrir Mon quotidien" style={styles.dailyButton}>
          <Ionicons name="grid-outline" size={18} color={theme.primary} />
          <Text style={{ color: theme.primary, fontWeight: '600' }}>Mon quotidien</Text>
        </Pressable>
      </View>
      {conflict && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/assistant', params: movableConflict ? { postpone: movableConflict.reminder.id } : {} })}
          style={[styles.suggestion, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Text style={{ color: theme.text }}>
            {`${conflict.length} tâches commencent à ${formatTime(conflict[0]!.dueAt)}. ${movableConflict ? 'Veux-tu en reporter une ?' : 'Ouvre Mr Robot pour les consulter.'}`}
          </Text>
        </Pressable>
      )}
      {overdue && (!conflict || showMoreSuggestions) && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/assistant', params: { postpone: overdue.id } })}
          style={[styles.suggestion, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Text style={{ color: theme.text }}>{`« ${overdue.title} » est encore en attente. Veux-tu le reporter à demain ?`}</Text>
        </Pressable>
      )}
      {conflict && overdue && (
        <Pressable accessibilityRole="button" onPress={() => setShowMoreSuggestions((current) => !current)}
          style={styles.moreSuggestion}>
          <Text style={{ color: theme.primary }}>{showMoreSuggestions ? 'Masquer le conseil' : 'Voir un autre conseil'}</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      {loading ? (
        <ActivityIndicator color={theme.primary} accessibilityLabel={fr.common.loading} />
      ) : (
        <ReminderSectionList
          groups={visibleGroups}
          header={header}
          empty={<EmptyState icon={appIcons.emptyToday} title={fr.emptyStates.today.title}
            message={fr.emptyStates.today.message} />}
          categoriesById={categoriesById}
          onComplete={(reminder) => {
            complete(reminder);
          }}
          onDelete={(reminder) => {
            remove(reminder);
          }}
          onPress={openReminder}
        />
      )}
      <UndoSnackbar
        visible={pendingUndo !== null}
        message={pendingUndo?.message ?? ''}
        onUndo={() => {
          undo();
        }}
        onDismiss={dismissUndo}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: { paddingTop: 20, paddingBottom: 12, gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  heading: { fontSize: 30, fontWeight: '700', marginBottom: 4 },
  hero: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 18, gap: 14 },
  heroHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  heroLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, flexShrink: 1 },
  assistantButton: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assistantButtonText: { fontSize: 16, fontWeight: '700' },
  dailyButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  welcome: { fontSize: 17, lineHeight: 25 },
  suggestion: { padding: 14, borderWidth: 1, borderRadius: 14 },
  moreSuggestion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
});
