import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useMemo } from 'react';
import type { ReactNode } from 'react';

import { SwipeableReminderRow } from '@/components/SwipeableReminderRow';
import { AnimatedAppear } from '@/components/AnimatedAppear';
import type { Category, Reminder } from '@/domain/types';
import type { ReminderGroup } from '@/domain/grouping';
import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

/** Élément aplati de la liste : un titre de groupe ou une carte de rappel. */
type ReminderListItem =
  | { kind: 'header'; key: string; label: string }
  | { kind: 'reminder'; key: string; reminder: Reminder };

interface ReminderSectionListProps {
  groups: ReminderGroup[];
  categoriesById: Map<string, Category>;
  onComplete: (reminder: Reminder) => void;
  onDelete: (reminder: Reminder) => void;
  onPress: (reminder: Reminder) => void;
  header?: ReactNode;
  empty?: ReactNode;
}

/**
 * Liste virtualisée de rappels groupés : une ligne de titre par groupe
 * (En retard, Aujourd'hui, …) puis les cartes balayables.
 * Une seule FlatList aplatit les groupes : plus fluide qu'une SectionList
 * imbriquée sur un téléphone d'entrée de gamme.
 */
export function ReminderSectionList({
  groups,
  categoriesById,
  onComplete,
  onDelete,
  onPress,
  header,
  empty,
}: ReminderSectionListProps) {
  const theme = useAppTheme();

  const items = useMemo<ReminderListItem[]>(
    () =>
      groups.flatMap((group) => [
        { kind: 'header' as const, key: `header-${group.key}`, label: fr.lists.groups[group.key] },
        ...group.reminders.map(
          (reminder): ReminderListItem => ({
            kind: 'reminder' as const,
            key: reminder.id,
            reminder,
          }),
        ),
      ]),
    [groups],
  );

  return (
    <FlatList
      data={items}
      ListHeaderComponent={header ? <>{header}</> : null}
      ListEmptyComponent={empty ? <>{empty}</> : null}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) =>
        item.kind === 'header' ? (
          <Text style={[styles.header, { color: theme.textMuted }]}>{item.label}</Text>
        ) : (
          <View style={styles.row}>
            <AnimatedAppear>
              <SwipeableReminderRow
                reminder={item.reminder}
                category={item.reminder.categoryId ? categoriesById.get(item.reminder.categoryId) ?? null : null}
                onComplete={onComplete}
                onDelete={onDelete}
                onPress={onPress}
              />
            </AnimatedAppear>
          </View>
        )
      }
      contentContainerStyle={styles.content}
      // Optimisations de fluidité : lignes hors écran non rendues, fenêtre
      // réduite pour limiter le travail de préparation des cellules.
      removeClippedSubviews
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={7}
    />
  );
}

const styles = StyleSheet.create({
  header: {
    fontSize: fs.sm,
    fontWeight: fw.bold,
    textTransform: 'uppercase',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    marginLeft: spacing.xs,
  },
  row: {
    marginBottom: spacing.sm,
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: 96,
  },
});
