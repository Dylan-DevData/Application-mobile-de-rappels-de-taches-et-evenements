import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CategoryChip } from '@/components/CategoryChip';
import { fr } from '@/i18n/fr';
import type { Category, Reminder } from '@/domain/types';
import { radius, spacing } from '@/theme/spacing';
import { type IconName } from '@/theme/icons';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';
import { formatDueDate } from '@/utils/dates';

interface ReminderCardProps {
  reminder: Reminder;
  /** Catégorie du rappel, ou null s'il n'en a pas. */
  category: Category | null;
  /** Appui sur la carte : ouvre l'écran d'édition. */
  onPress: (reminder: Reminder) => void;
  /** Formate l'échéance (injecté pour tester sans dépendre de l'horloge). */
  formatWhen?: (dueAt: number) => string;
  /** Instant de référence pour détecter les retards (injectable en test). */
  now?: number;
}

/** Icône de récurrence affichée à côté de l'heure. */
function recurrenceIcon(recurrence: Reminder['recurrence']): IconName | null {
  switch (recurrence) {
    case 'daily':
      return 'repeat';
    case 'weekly':
      return 'calendar-outline';
    case 'monthly':
      return 'calendar-number-outline';
    case 'none':
      return null;
  }
}

/** Libellé parlé de la récurrence, pour les lecteurs d'écran. */
function recurrenceLabel(recurrence: Reminder['recurrence']): string | null {
  switch (recurrence) {
    case 'daily':
      return fr.reminderCard.repeatedDaily;
    case 'weekly':
      return fr.reminderCard.repeatedWeekly;
    case 'monthly':
      return fr.reminderCard.repeatedMonthly;
    case 'none':
      return null;
  }
}

/**
 * Carte de rappel : barre colorée de catégorie, titre, heure, priorité et
 * récurrence. Mémoïsée pour éviter les re-rendus de toute la liste au
 * défilement (exigence de fluidité sur téléphone d'entrée de gamme).
 */
export const ReminderCard = memo(function ReminderCard({
  reminder,
  category,
  onPress,
  formatWhen,
  now,
}: ReminderCardProps) {
  const theme = useAppTheme();
  const nowMs = now ?? Date.now();
  const isOverdue = reminder.dueAt !== null && reminder.dueAt < nowMs;
  const when =
    reminder.dueAt !== null
      ? (formatWhen ? formatWhen(reminder.dueAt) : formatDueDate(reminder.dueAt, nowMs))
      : fr.reminderCard.noTime;
  const recurrence = recurrenceIcon(reminder.recurrence);
  const isHighPriority = reminder.priority === 'high';

  const accessibilityLabel = [
    reminder.title,
    when,
    isOverdue ? fr.reminderCard.overdue : null,
    recurrenceLabel(reminder.recurrence),
    isHighPriority ? fr.reminderCard.highPriority : null,
    category?.name ?? null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      onPress={() => onPress(reminder)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {/* Barre colorée de catégorie : repère visuel immédiat dans la liste. */}
      <View
        style={[
          styles.categoryBar,
          { backgroundColor: category?.color ?? theme.primary },
        ]}
      />
      <View style={styles.content}>
        <Text numberOfLines={2} style={[styles.title, { color: theme.text }]}>
          {reminder.title}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons
            name={reminder.dueAt === null ? 'time-outline' : 'alarm-outline'}
            size={14}
            color={isOverdue ? theme.warning : theme.textMuted}
          />
          <Text
            style={[
              styles.when,
              { color: isOverdue ? theme.warning : theme.textMuted },
            ]}
          >
            {when}
          </Text>
          {recurrence !== null && (
            <Ionicons name={recurrence} size={14} color={theme.textMuted} />
          )}
          {isHighPriority && (
            <Ionicons
              name="alert-circle"
              size={14}
              color={theme.danger}
              accessibilityLabel={fr.reminderCard.highPriority}
            />
          )}
        </View>
      </View>
      {category !== null && (
        <CategoryChip name={category.name} color={category.color} />
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    overflow: 'hidden',
    minHeight: 64,
  },
  categoryBar: {
    width: 4,
    alignSelf: 'stretch',
  },
  content: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  title: {
    fontSize: fs.md,
    fontWeight: fw.semibold,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  when: {
    fontSize: fs.sm,
  },
});
