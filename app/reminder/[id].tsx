import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useEffect, useState } from 'react';

import { ReminderPreview, type ReminderDraft } from '@/components/ReminderPreview';
import { useAppReminderService } from '@/hooks/useNotificationResponses';
import { fr } from '@/i18n/fr';
import { notifySuccess } from '@/utils/haptics';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';
import type { Reminder } from '@/domain/types';

/**
 * Modal de modification d'un rappel existant, ouvert au toucher d'une carte
 * dans les listes. Même aperçu modifiable que la création : titre, date,
 * heure, répétition, priorité et catégorie. À la confirmation, la
 * notification est annulée puis reprogrammée par le service.
 */
export default function EditReminderScreen() {
  const theme = useAppTheme();
  const service = useAppReminderService();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [draft, setDraft] = useState<ReminderDraft | null>(null);
  const [notFound, setNotFound] = useState(false);

  // Chargement du rappel : la base est la source de vérité, l'écran ne
  // modifie que le brouillon jusqu'à la confirmation.
  useEffect(() => {
    if (!service || typeof id !== 'string') {
      return;
    }
    const loaded = service.getReminder(id);
    if (loaded === null) {
      setNotFound(true);
      return;
    }
    setReminder(loaded);
    setDraft({
      title: loaded.title,
      dueAt: loaded.dueAt,
      hasTime: loaded.hasTime,
      recurrence: loaded.recurrence,
      weekday: loaded.weekday,
      priority: loaded.priority,
      categoryId: loaded.categoryId,
    });
  }, [service, id]);

  /** Enregistre les modifications : le service reprogramme la notification. */
  const handleSave = useCallback(async () => {
    if (!service || !reminder || !draft) {
      return;
    }
    await service.updateReminder({
      ...reminder,
      title: draft.title,
      dueAt: draft.dueAt,
      hasTime: draft.hasTime,
      recurrence: draft.recurrence,
      weekday: draft.weekday,
      priority: draft.priority,
      categoryId: draft.categoryId,
    });
    notifySuccess();
    router.back();
  }, [service, reminder, draft]);  if (notFound) {
    return (
      <SafeAreaView style={[styles.container, styles.center, { backgroundColor: theme.background }]}>
        <Text style={[styles.notFound, { color: theme.textMuted }]}>{fr.editReminder.notFound}</Text>
      </SafeAreaView>
    );
  }

  if (!draft) {
    return (
      <SafeAreaView style={[styles.container, styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.primary} accessibilityLabel={fr.common.loading} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{fr.editReminder.title}</Text>
      </View>
      <ReminderPreview
        draft={draft}
        categories={service?.listCategories() ?? []}
        now={Date.now()}
        onChange={setDraft}
        onConfirm={handleSave}
        canConfirm={draft.title.trim().length > 0}
        confirmLabel={fr.editReminder.save}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: fs.xl,
    fontWeight: fw.bold,
  },
  notFound: {
    fontSize: fs.md,
    textAlign: 'center',
    padding: spacing.lg,
    borderRadius: radius.md,
  },
});
