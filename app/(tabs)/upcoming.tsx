import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { CategoryChip } from '@/components/CategoryChip';
import { EmptyState } from '@/components/EmptyState';
import { ReminderSectionList } from '@/components/ReminderSectionList';
import { UndoSnackbar } from '@/components/UndoSnackbar';
import { groupReminders, type ReminderGroupKey } from '@/domain/grouping';
import { useReminders } from '@/hooks/useReminders';
import { fr } from '@/i18n/fr';
import { appIcons } from '@/theme/icons';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

/** Groupes affichés dans l'onglet À venir : tout ce qui est après aujourd'hui. */
const UPCOMING_GROUP_KEYS: ReadonlySet<ReminderGroupKey> = new Set([
  'tomorrow',
  'thisWeek',
  'undated',
  'later',
]);

/**
 * Onglet « À venir » : rappels des prochains jours, recherche par mot-clé et
 * filtre par catégorie, gestes de terminaison et suppression avec annulation.
 */
export default function UpcomingScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { reminders, categories, categoriesById, loading, pendingUndo, complete, remove, undo, dismissUndo } =
    useReminders('active');
  const [query, setQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  const normalizedQuery = query.trim().toLowerCase();

  const visibleGroups = useMemo(() => {
    const filtered = reminders.filter((reminder) => {
      const matchesQuery =
        normalizedQuery.length === 0 ||
        reminder.title.toLowerCase().includes(normalizedQuery) ||
        (reminder.notes?.toLowerCase().includes(normalizedQuery) ?? false);
      const matchesCategory = selectedCategoryId === null || reminder.categoryId === selectedCategoryId;
      return matchesQuery && matchesCategory;
    });
    return groupReminders(filtered, now).filter((group) => UPCOMING_GROUP_KEYS.has(group.key));
  }, [reminders, normalizedQuery, selectedCategoryId, now]);

  const openReminder = useCallback(
    (reminder: { id: string }) => {
      router.push(`/reminder/${reminder.id}`);
    },
    [router],
  );

  const hasFilters = normalizedQuery.length > 0 || selectedCategoryId !== null;
  const showEmptyList = !loading && visibleGroups.length === 0;
  const showSearchEmpty = showEmptyList && hasFilters;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
      edges={['top']}
    >
      <View style={styles.padding}>
        {/* Recherche par mot-clé dans le titre et les notes. */}
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={fr.lists.searchPlaceholder}
          placeholderTextColor={theme.textMuted}
          accessibilityLabel={fr.lists.searchPlaceholder}
          style={[
            styles.search,
            { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text },
          ]}
        />
        {/* Filtre par catégorie : chips horizontales, « Toutes » réinitialise. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
          accessibilityLabel={fr.lists.filterLabel}
        >
          <Pressable
            onPress={() => setSelectedCategoryId(null)}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedCategoryId === null }}
            style={[
              styles.allChip,
              {
                backgroundColor: selectedCategoryId === null ? theme.primaryMuted : theme.surface,
                borderColor: selectedCategoryId === null ? theme.primary : theme.border,
              },
            ]}
          >
            <Text
              style={[
                styles.allChipLabel,
                { color: selectedCategoryId === null ? theme.primary : theme.text },
              ]}
            >
              {fr.lists.filterAll}
            </Text>
          </Pressable>
          {categories.map((category) => (
            <CategoryChip
              key={category.id}
              name={category.name}
              color={category.color}
              selected={selectedCategoryId === category.id}
              onPress={() =>
                setSelectedCategoryId((current) =>
                  current === category.id ? null : category.id,
                )
              }
            />
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator color={theme.primary} accessibilityLabel={fr.common.loading} />
      ) : showEmptyList ? (
        showSearchEmpty ? (
          <EmptyState
            icon={appIcons.emptySearch}
            title={fr.emptyStates.search.title}
            message={fr.emptyStates.search.message}
          />
        ) : (
          <EmptyState
            icon={appIcons.emptyUpcoming}
            title={fr.emptyStates.upcoming.title}
            message={fr.emptyStates.upcoming.message}
            examples={fr.emptyStates.upcoming.examples}
          />
        )
      ) : (
        <ReminderSectionList
          groups={visibleGroups}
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
  padding: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    fontSize: fs.md,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  allChip: {
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    minHeight: 36,
    justifyContent: 'center',
  },
  allChipLabel: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
});
