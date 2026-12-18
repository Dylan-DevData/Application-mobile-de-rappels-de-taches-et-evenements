import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useCallback, memo } from 'react';

import { CategoryChip } from '@/components/CategoryChip';
import { EmptyState } from '@/components/EmptyState';
import { useReminders } from '@/hooks/useReminders';
import { fr } from '@/i18n/fr';
import type { Category, Reminder } from '@/domain/types';
import { appIcons } from '@/theme/icons';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';
import { formatHistoryDate } from '@/utils/dates';

interface HistoryRowProps {
  reminder: Reminder;
  category: Category | null;
  onPress: (reminder: Reminder) => void;
}

/** Ligne d'historique : titre, date de complétion, catégorie. */
const HistoryRow = memo(function HistoryRow({ reminder, category, onPress }: HistoryRowProps) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={() => onPress(reminder)}
      accessibilityRole="button"
      accessibilityLabel={reminder.title}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons name="checkmark-done" size={18} color={theme.success} />
      <View style={styles.rowContent}>
        <Text numberOfLines={2} style={[styles.title, { color: theme.text }]}>
          {reminder.title}
        </Text>
        <Text style={[styles.completedAt, { color: theme.textMuted }]}>
          {reminder.completedAt !== null ? formatHistoryDate(reminder.completedAt) : ''}
        </Text>
      </View>
      {category !== null && <CategoryChip name={category.name} color={category.color} />}
    </Pressable>
  );
});

/**
 * Onglet « Historique » : rappels terminés, du plus récent au plus ancien.
 * Lecture seule : un rappel terminé n'a plus de gestes, mais reste consultable.
 */
export default function HistoryScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { reminders, categoriesById, loading } = useReminders('done');

  const openReminder = useCallback(
    (reminder: Reminder) => {
      router.push(`/reminder/${reminder.id}`);
    },
    [router],
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
      edges={['top']}
    >
      {loading ? (
        <ActivityIndicator color={theme.primary} accessibilityLabel={fr.common.loading} />
      ) : reminders.length === 0 ? (
        <EmptyState
          icon={appIcons.emptyHistory}
          title={fr.emptyStates.history.title}
          message={fr.emptyStates.history.message}
        />
      ) : (
        <FlatList
          data={reminders}
          keyExtractor={(reminder) => reminder.id}
          renderItem={({ item }) => (
            <View style={styles.rowSpacing}>
              <HistoryRow
                reminder={item}
                category={
                  item.categoryId !== null ? categoriesById.get(item.categoryId) ?? null : null
                }
                onPress={openReminder}
              />
            </View>
          )}
          contentContainerStyle={styles.content}
          removeClippedSubviews
          initialNumToRender={10}
          windowSize={7}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    minHeight: 64,
    padding: spacing.md,
  },
  rowContent: {
    flex: 1,
    gap: spacing.xs,
  },
  rowSpacing: {
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: fs.md,
    fontWeight: fw.medium,
  },
  completedAt: {
    fontSize: fs.sm,
  },
  content: {
    padding: spacing.md,
    paddingBottom: 96,
  },
});
