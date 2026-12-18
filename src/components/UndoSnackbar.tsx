import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fr } from '@/i18n/fr';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

interface UndoSnackbarProps {
  /** Vrai quand un action vient d'être effectuée et peut être annulée. */
  visible: boolean;
  /** Message affiché, par exemple « Rappel supprimé ». */
  message: string;
  /** Appui sur « Annuler » : restaure l'état d'avant l'action. */
  onUndo: () => void;
  /** Fin de la fenêtre d'annulation (délai écoulé ou fermeture). */
  onDismiss: () => void;
  /** Durée d'affichage en millisecondes. */
  durationMs?: number;
}

const UNDO_DURATION_MS = 5000;

/**
 * Barre d'annulation en bas d'écran : « Rappel supprimé — Annuler ».
 * Reste visible quelques secondes puis disparaît d'elle-même ; respecte les
 * zones de sécurité en bas (barre de gestes Android).
 */
export function UndoSnackbar({
  visible,
  message,
  onUndo,
  onDismiss,
  durationMs = UNDO_DURATION_MS,
}: UndoSnackbarProps) {
  const theme = useAppTheme();

  useEffect(() => {
    if (!visible) {
      return;
    }
    const timer = setTimeout(onDismiss, durationMs);
    return () => {
      clearTimeout(timer);
    };
  }, [visible, durationMs, onDismiss]);

  if (!visible) {
    return null;
  }

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <Animated.View
        entering={SlideInDown.duration(200)}
        exiting={SlideOutDown.duration(150)}
        style={[styles.bar, { backgroundColor: theme.text }]}
        accessibilityLiveRegion="polite"
      >
        <Text numberOfLines={1} style={[styles.message, { color: theme.background }]}>
          {message}
        </Text>
        <Pressable
          onPress={onUndo}
          accessibilityRole="button"
          accessibilityLabel={`${fr.lists.undo} : ${message}`}
          hitSlop={12}
          style={styles.undoButton}
        >
          <Ionicons name="arrow-undo" size={16} color={theme.primary} />
          <Text style={[styles.undoLabel, { color: theme.primary }]}>{fr.lists.undo}</Text>
        </Pressable>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.lg,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  message: {
    flexShrink: 1,
    fontSize: fs.sm,
  },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginLeft: spacing.md,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    minHeight: 44,
  },
  undoLabel: {
    fontSize: fs.sm,
    fontWeight: fw.bold,
    textTransform: 'uppercase',
  },
});
