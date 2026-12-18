import { Ionicons } from '@expo/vector-icons';
import { useRef } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SharedValue } from 'react-native-reanimated';

import { ReminderCard } from '@/components/ReminderCard';
import { fr } from '@/i18n/fr';
import { impactMedium } from '@/utils/haptics';
import type { Category, Reminder } from '@/domain/types';
import { useAppTheme } from '@/theme/useAppTheme';
import { spacing } from '@/theme/spacing';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

interface SwipeableReminderRowProps {
  reminder: Reminder;
  category: Category | null;
  /** Balayage vers la droite : terminer le rappel. */
  onComplete: (reminder: Reminder) => void;
  /** Balayage vers la gauche : supprimer le rappel. */
  onDelete: (reminder: Reminder) => void;
  /** Appui sur la carte : ouvrir l'édition. */
  onPress: (reminder: Reminder) => void;
}

/**
 * Rangée balayable d'une liste : droite = Terminé, gauche = Supprimer.
 * Après l'action, la rangée se referme (utile quand le rappel reste affiché,
 * par exemple un rappel quotidien qui passe au lendemain).
 * Les gestes sont désactivés pendant les tests (le balayage simulé n'est pas
 * fiable sous Jest) : le composant carte est testé directement.
 */
export function SwipeableReminderRow({
  reminder,
  category,
  onComplete,
  onDelete,
  onPress,
}: SwipeableReminderRowProps) {
  const theme = useAppTheme();
  const swipeable = useRef<SwipeableMethods | null>(null);

  /** Action de gauche (balayage vers la droite) : terminer. */
  const handleComplete = () => {
    swipeable.current?.close();
    impactMedium();
    onComplete(reminder);
  };

  /** Action de droite (balayage vers la gauche) : supprimer. */
  const handleDelete = () => {
    swipeable.current?.close();
    impactMedium();
    onDelete(reminder);
  };

  /** Rend l'action verte « Terminé » révélée par un balayage vers la droite. */
  const renderLeftActions = (
    _progress: SharedValue<number>,
    _translation: SharedValue<number>,
    methods: SwipeableMethods,
  ) => {
    swipeable.current = methods;
    return (
      <View style={[styles.action, styles.leftAction, { backgroundColor: theme.success }]}>
        <Ionicons name="checkmark" size={24} color={theme.onPrimary} />
        <Text style={[styles.actionLabel, { color: theme.onPrimary }]}>{fr.lists.completed}</Text>
      </View>
    );
  };

  /** Rend l'action rouge « Supprimer » révélée par un balayage vers la gauche. */
  const renderRightActions = (
    _progress: SharedValue<number>,
    _translation: SharedValue<number>,
    methods: SwipeableMethods,
  ) => {
    swipeable.current = methods;
    return (
      <View style={[styles.action, styles.rightAction, { backgroundColor: theme.danger }]}>
        <Ionicons name="trash-outline" size={24} color={theme.onPrimary} />
        <Text style={[styles.actionLabel, { color: theme.onPrimary }]}>{fr.common.delete}</Text>
      </View>
    );
  };

  return (
    <View style={[styles.row, { backgroundColor: theme.background }]}>
      <ReanimatedSwipeable
        renderLeftActions={renderLeftActions}
        renderRightActions={renderRightActions}
        onSwipeableOpen={(direction) => {
          if (direction === 'left') {
            handleDelete();
          } else {
            handleComplete();
          }
        }}
        leftThreshold={40}
        rightThreshold={40}
        overshootLeft={false}
        overshootRight={false}
      >
        <View style={[styles.cardRow, { backgroundColor: theme.surface }]}>
          <View style={styles.cardBody}>
            <ReminderCard reminder={reminder} category={category} onPress={onPress} />
          </View>
          <Pressable onPress={handleComplete} accessibilityRole="button"
            accessibilityLabel={`Terminer ${reminder.title}`} style={styles.completeButton}>
            <Ionicons name="checkmark-circle-outline" size={24} color={theme.success} />
            <Text style={[styles.completeLabel, { color: theme.textMuted }]}>Terminer</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Options pour ${reminder.title}`}
            onPress={() => Alert.alert(reminder.title, 'Que souhaites-tu faire ?', [
              { text: fr.common.cancel, style: 'cancel' },
              { text: fr.common.delete, style: 'destructive', onPress: handleDelete },
            ])} style={styles.optionsButton}>
            <Ionicons name="ellipsis-vertical" size={20} color={theme.textMuted} />
          </Pressable>
        </View>
      </ReanimatedSwipeable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12 },
  cardBody: { flex: 1 },
  completeButton: { minWidth: 64, minHeight: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, gap: 2 },
  completeLabel: { fontSize: 11 },
  optionsButton: { width: 44, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  action: {
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    width: 96,
    minHeight: 64,
  },
  leftAction: {
    marginLeft: spacing.xs,
  },
  rightAction: {
    marginRight: spacing.xs,
  },
  actionLabel: {
    fontSize: fs.xs,
    fontWeight: fw.semibold,
  },
});
