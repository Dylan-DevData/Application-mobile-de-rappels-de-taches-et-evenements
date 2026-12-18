import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { fr } from '@/i18n/fr';
import type { ReminderPriority, ReminderRecurrence } from '@/domain/types';
import { radius, spacing } from '@/theme/spacing';
import { appIcons } from '@/theme/icons';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';
import { formatDueDate, formatTime } from '@/utils/dates';

/** Brouillon d'un rappel en cours de création, éditable dans l'aperçu. */
export interface ReminderDraft {
  title: string;
  dueAt: number | null;
  /** Vrai si l'utilisateur a explicitement donné l'heure dans sa phrase. */
  hasTime: boolean;
  recurrence: ReminderRecurrence;
  /** Jour de la semaine (convention Expo) pour la répétition hebdomadaire. */
  weekday: number | null;
  priority: ReminderPriority;
  categoryId: string | null;
}

interface ReminderPreviewProps {
  draft: ReminderDraft;
  categories: { id: string; name: string; color: string }[];
  /** Instant de référence pour le formatage des dates. */
  now: number;
  /** Chaque modification du brouillon remonte à l'écran. */
  onChange: (draft: ReminderDraft) => void;
  /** Confirmation : crée le rappel. */
  onConfirm: () => void;
  /** Désactive le bouton de confirmation (titre vide par exemple). */
  canConfirm?: boolean;
  /** Libellé du bouton de confirmation (création ou enregistrement). */
  confirmLabel?: string;
  /** Cache le bouton quand plusieurs aperçus partagent une confirmation. */
  showConfirm?: boolean;
}

/** Options de répétition, dans l'ordre d'affichage. */
const RECURRENCE_OPTIONS: readonly ReminderRecurrence[] = ['none', 'daily', 'weekly', 'monthly'];

/** Libellé d'une option de répétition. */
function recurrenceLabel(recurrence: ReminderRecurrence): string {
  switch (recurrence) {
    case 'none':
      return fr.newReminder.recurrenceNone;
    case 'daily':
      return fr.newReminder.recurrenceDaily;
    case 'weekly':
      return fr.newReminder.recurrenceWeekly;
    case 'monthly':
      return fr.newReminder.recurrenceMonthly;
  }
}

/**
 * Carte d'aperçu modifiable : titre, date, heure, répétition, priorité et
 * catégorie. L'utilisateur vérifie ce que l'application a compris de sa
 * phrase (clavier ou voix) puis confirme en un toucher.
 * Sans heure explicite dans la phrase, un indicateur « heure par défaut »
 * est affiché : la valeur proposée reste ajustable.
 */
export function ReminderPreview({
  draft,
  categories,
  now,
  onChange,
  onConfirm,
  canConfirm = true,
  confirmLabel = fr.newReminder.create,
  showConfirm = true,
}: ReminderPreviewProps) {
  const theme = useAppTheme();
  const [pickerMode, setPickerMode] = useState<'date' | 'time' | null>(null);
  const showDefaultTimeIndicator = draft.dueAt !== null && !draft.hasTime;

  /** Change le titre en conservant le reste du brouillon. */
  const handleTitleChange = (title: string) => {
    onChange({ ...draft, title });
  };

  /** Applique la date choisie ; met à jour le jour de la semaine si hebdo. */
  const handleDateChange = (event: { type: string }, date?: Date) => {
    setPickerMode(null);
    // Fermeture sans choix (bouton Annuler d'Android) : rien à faire.
    if (event.type === 'dismissed' || !date) {
      return;
    }
    const base = draft.dueAt !== null ? new Date(draft.dueAt) : new Date(now);
    const merged = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      base.getHours(),
      base.getMinutes(),
    );
    // Convention Expo : 1 = dimanche … 7 = samedi (getDay() : 0 = dimanche).
    onChange({ ...draft, dueAt: merged.getTime(), weekday: merged.getDay() + 1 });
  };

  /** Applique l'heure choisie : elle devient explicite (hasTime = true). */
  const handleTimeChange = (event: { type: string }, date?: Date) => {
    setPickerMode(null);
    if (event.type === 'dismissed' || !date) {
      return;
    }
    const base = draft.dueAt !== null ? new Date(draft.dueAt) : new Date(now);
    const merged = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      date.getHours(),
      date.getMinutes(),
    );
    onChange({ ...draft, dueAt: merged.getTime(), hasTime: true });
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>{fr.newReminder.previewTitle}</Text>

      {/* Titre modifiable : ce que l'application a compris de la phrase. */}
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{fr.newReminder.editTitle}</Text>
      <TextInput
        value={draft.title}
        onChangeText={handleTitleChange}
        multiline
        accessibilityLabel={fr.newReminder.editTitle}
        style={[
          styles.titleInput,
          { backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.text },
        ]}
      />

      {/* Date : ouvre le sélecteur natif. */}
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{fr.newReminder.editDate}</Text>
      <Pressable
        onPress={() => setPickerMode('date')}
        accessibilityRole="button"
        accessibilityLabel={`${fr.newReminder.editDate} : ${
          draft.dueAt !== null ? formatDueDate(draft.dueAt, now) : fr.newReminder.noDate
        }`}
        style={[styles.valueButton, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
      >
        <Ionicons name="calendar-outline" size={18} color={theme.primary} />
        <Text style={[styles.valueText, { color: theme.text }]}>
          {draft.dueAt !== null ? formatDueDate(draft.dueAt, now) : fr.newReminder.noDate}
        </Text>
      </Pressable>

      {/* Heure : ouvre le sélecteur natif, avec indicateur d'heure par défaut. */}
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{fr.newReminder.editTime}</Text>
      <Pressable
        onPress={() => setPickerMode('time')}
        accessibilityRole="button"
        accessibilityLabel={fr.newReminder.editTime}
        style={[styles.valueButton, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
      >
        <Ionicons name="time-outline" size={18} color={theme.primary} />
        {/* Le bouton heure n'affiche que l'heure : la date complète est déjà sur le bouton date. */}
        <Text style={[styles.valueText, { color: theme.text }]}>
          {draft.dueAt !== null ? formatTime(draft.dueAt) : fr.newReminder.noDate}
        </Text>
        {showDefaultTimeIndicator && (
          <View style={[styles.defaultBadge, { backgroundColor: theme.primaryMuted }]}>
            <Text style={[styles.defaultBadgeText, { color: theme.primary }]}>
              {fr.newReminder.defaultTimeIndicator}
            </Text>
          </View>
        )}
      </Pressable>

      {/* Répétition : boutons segmentés. */}
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
        {fr.newReminder.editRecurrence}
      </Text>
      <View style={styles.segmentRow}>
        {RECURRENCE_OPTIONS.map((option) => {
          const selected = draft.recurrence === option;
          return (
            <Pressable
              key={option}
              onPress={() => onChange({ ...draft, recurrence: option })}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.segment,
                {
                  backgroundColor: selected ? theme.primaryMuted : theme.surfaceMuted,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: selected ? theme.primary : theme.text },
                ]}
                numberOfLines={1}
              >
                {recurrenceLabel(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Priorité : normale ou haute. */}
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
        {fr.newReminder.editPriority}
      </Text>
      <View style={styles.segmentRow}>
        {(['normal', 'high'] as const).map((option) => {
          const selected = draft.priority === option;
          const label =
            option === 'normal' ? fr.newReminder.priorityNormal : fr.newReminder.priorityHigh;
          return (
            <Pressable
              key={option}
              onPress={() => onChange({ ...draft, priority: option })}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.segment,
                {
                  backgroundColor: selected ? theme.primaryMuted : theme.surfaceMuted,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={[styles.segmentText, { color: selected ? theme.primary : theme.text }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Catégorie : chips horizontales, « Aucune » réinitialise. */}
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
        {fr.newReminder.editCategory}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {[
          { id: null, name: fr.newReminder.noCategory, color: theme.textMuted },
          ...categories,
        ].map((category) => {
          const selected = draft.categoryId === category.id;
          return (
            <Pressable
              key={category.id ?? 'none'}
              onPress={() => onChange({ ...draft, categoryId: category.id })}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.categoryChip,
                {
                  backgroundColor: selected ? theme.primaryMuted : theme.surfaceMuted,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <View style={[styles.categoryDot, { backgroundColor: category.color }]} />
              <Text style={[styles.categoryText, { color: theme.text }]}>{category.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Confirmation : crée le rappel et programme la notification. */}
      {showConfirm && (
      <Pressable
        onPress={onConfirm}
        disabled={!canConfirm}
        accessibilityRole="button"
        accessibilityLabel={confirmLabel}
        style={({ pressed }) => [
          styles.confirmButton,
          {
            backgroundColor: canConfirm ? theme.primary : theme.surfaceMuted,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Ionicons
          name={appIcons.add}
          size={20}
          color={canConfirm ? theme.onPrimary : theme.textMuted}
        />
        <Text
          style={[
            styles.confirmText,
            { color: canConfirm ? theme.onPrimary : theme.textMuted },
          ]}
        >
          {confirmLabel}
        </Text>
      </Pressable>
      )}

      {/* Sélecteurs natifs, montés seulement à la demande. */}
      {pickerMode !== null && (
        <DateTimePicker
          value={draft.dueAt !== null ? new Date(draft.dueAt) : new Date(now)}
          mode={pickerMode}
          is24Hour
          locale="fr-FR"
          onChange={pickerMode === 'date' ? handleDateChange : handleTimeChange}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sectionTitle: {
    fontSize: fs.lg,
    fontWeight: fw.bold,
    marginBottom: spacing.xs,
  },
  fieldLabel: {
    fontSize: fs.sm,
    fontWeight: fw.semibold,
    textTransform: 'uppercase',
    marginTop: spacing.sm,
  },
  titleInput: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 44,
    padding: spacing.sm,
    fontSize: fs.md,
    textAlignVertical: 'top',
  },
  valueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    flexWrap: 'wrap',
  },
  valueText: {
    fontSize: fs.md,
    flexShrink: 1,
  },
  defaultBadge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginLeft: 'auto',
  },
  defaultBadgeText: {
    fontSize: fs.xs,
    fontWeight: fw.medium,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  segment: {
    flexGrow: 1,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    alignItems: 'center',
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    minHeight: 36,
  },
  categoryDot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  categoryText: {
    fontSize: fs.sm,
  },
  confirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    minHeight: 52,
    marginTop: spacing.md,
  },
  confirmText: {
    fontSize: fs.md,
    fontWeight: fw.bold,
  },
});
