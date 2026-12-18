import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fr } from '@/i18n/fr';
import { appIcons } from '@/theme/icons';
import { impactMedium } from '@/utils/haptics';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';

/** Hauteur indicative de la barre d'onglets, pour poser le FAB juste au-dessus. */
const TAB_BAR_INDICATIVE_HEIGHT = 56;

/** Diamètre du bouton micro flottant, bien au-dessus du minimum de 44 px. */
const FAB_SIZE = 60;

/** Bouton de création, distinct de la conversation avec Mr Robot. */
export function MicFab() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { bottom: insets.bottom + TAB_BAR_INDICATIVE_HEIGHT + spacing.sm }]}
    >
      <Pressable
        onPress={() => {
          impactMedium();
          router.push('/reminder/new');
        }}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: pressed ? theme.primaryMuted : theme.primary },
        ]}
        accessibilityRole="button"
        accessibilityLabel={fr.fab.accessibilityLabel}
      >
        <Ionicons name={appIcons.add} size={28} color={theme.onPrimary} />
        <Text style={[styles.label, { color: theme.onPrimary }]}>Ajouter</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: spacing.md,
    alignItems: 'flex-end',
  },
  fab: {
    height: FAB_SIZE,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
    flexDirection: 'row',
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
  },
  label: { fontSize: 15, fontWeight: '700' },
});
