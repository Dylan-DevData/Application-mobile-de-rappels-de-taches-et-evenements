import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { radius, spacing } from '@/theme/spacing';
import { type IconName } from '@/theme/icons';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

interface EmptyStateProps {
  /** Grande icône d'illustration. */
  icon: IconName;
  /** Titre court de l'état vide. */
  title: string;
  /** Message explicatif. */
  message: string;
  /** Phrases d'exemple à essayer, affichées sous forme de chips. */
  examples?: readonly string[];
}

/**
 * État vide soigné : illustration, titre, message et exemples de phrases.
 * Utilisé par les listes (Aujourd'hui, À venir, Historique, recherche).
 */
export function EmptyState({ icon, title, message, examples }: EmptyStateProps) {
  const theme = useAppTheme();
  const hasExamples = examples !== undefined && examples.length > 0;

  return (
    <View style={styles.container}>
      <View style={[styles.illustration, { backgroundColor: theme.primaryMuted }]}>
        <Ionicons name={icon} size={56} color={theme.primary} />
      </View>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.message, { color: theme.textMuted }]}>{message}</Text>
      {hasExamples && (
        <View style={styles.examples}>
          <Text style={[styles.examplesLabel, { color: theme.textMuted }]}>
            {fr.common.tryPhrase}
          </Text>
          {examples.map((example) => (
            <View
              key={example}
              style={[styles.chip, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
            >
              <Text style={[styles.chipText, { color: theme.text }]}>{example}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  illustration: {
    width: 112,
    height: 112,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: fs.xl,
    fontWeight: fw.bold,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  message: {
    fontSize: fs.md,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  examples: {
    alignItems: 'center',
    gap: spacing.sm,
    width: '100%',
  },
  examplesLabel: {
    fontSize: fs.sm,
    fontWeight: fw.semibold,
    textTransform: 'uppercase',
  },
  chip: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: fs.md,
    textAlign: 'center',
  },
});
