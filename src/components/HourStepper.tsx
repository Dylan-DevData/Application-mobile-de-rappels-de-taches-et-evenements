import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

/** Props du sélecteur d'heure. */
export interface HourStepperProps {
  /** Libellé affiché au-dessus du sélecteur. */
  label: string;
  /** Heure sélectionnée (0-23). */
  value: number;
  /** Appelé avec la nouvelle heure (déjà bornée entre 0 et 23). */
  onChange: (hour: number) => void;
}

/** Bornes une heure entre 0 et 23. */
function clampHour(hour: number): number {
  return Math.min(Math.max(hour, 0), 23);
}

/**
 * Sélecteur d'heure simple : boutons moins / plus autour de l'affichage
 * « 8h ». Choix volontairement élémentaire (pas de dépendance native) et
 * zones tactiles larges, adapté aux écrans d'onboarding et de réglages.
 */
export function HourStepper({ label, value, onChange }: HourStepperProps) {
  const theme = useAppTheme();

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: theme.textMuted }]}>{label}</Text>
      <View
        style={[styles.stepper, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <Pressable
          onPress={() => onChange(clampHour(value - 1))}
          accessibilityRole="button"
          accessibilityLabel={`${label} : moins d’une heure`}
          style={({ pressed }) => [
            styles.button,
            pressed && { backgroundColor: theme.surfaceMuted },
          ]}
        >
          <Ionicons name="remove" size={22} color={theme.primary} />
        </Pressable>
        <Text style={[styles.value, { color: theme.text }]} accessibilityLiveRegion="polite">
          {value}h
        </Text>
        <Pressable
          onPress={() => onChange(clampHour(value + 1))}
          accessibilityRole="button"
          accessibilityLabel={`${label} : plus d’une heure`}
          style={({ pressed }) => [
            styles.button,
            pressed && { backgroundColor: theme.surfaceMuted },
          ]}
        >
          <Ionicons name="add" size={22} color={theme.primary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  button: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    flex: 1,
    textAlign: 'center',
    fontSize: fs.md,
    fontWeight: fw.semibold,
  },
});
