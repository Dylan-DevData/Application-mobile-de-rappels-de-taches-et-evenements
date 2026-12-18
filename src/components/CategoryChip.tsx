import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, spacing } from '@/theme/spacing';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

interface CategoryChipProps {
  /** Nom de la catégorie. */
  name: string;
  /** Couleur de la pastille (hex, stockée en base). */
  color: string;
  /** Décoche la catégorie si fourni (mode filtre). */
  selected?: boolean;
  /** Action au toucher (mode filtre). */
  onPress?: () => void;
}

/**
 * Pastille de catégorie : point coloré + nom.
 * Utilisée dans les cartes de rappel (lecture seule) et dans la barre de
 * filtres de l'écran À venir (touchable, avec état sélectionné).
 */
export function CategoryChip({ name, color, selected = false, onPress }: CategoryChipProps) {
  const theme = useAppTheme();

  const content = (
    <>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.label, { color: theme.text }]}>{name}</Text>
    </>
  );

  // Sans `onPress`, la pastille est un simple indicateur non interactif.
  if (!onPress) {
    return <View style={styles.container}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.container,
        styles.touchable,
        {
          backgroundColor: selected ? theme.primaryMuted : theme.surface,
          borderColor: selected ? theme.primary : theme.border,
        },
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minHeight: 32,
  },
  touchable: {
    paddingHorizontal: spacing.md,
    minHeight: 36,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  label: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
});
