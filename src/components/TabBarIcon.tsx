import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { tabIcons, type TabRouteName } from '@/theme/icons';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

interface TabBarIconProps {
  /** Onglet concerné : détermine les icônes pleine / contour. */
  routeName: TabRouteName;
  /** Vrai quand l'onglet est actif : on affiche la variante pleine. */
  focused: boolean;
  /** Couleur fournie par le navigateur (accent si actif, discret sinon). */
  color: string;
  /** Taille de l'icône fournie par le navigateur. */
  size: number;
  /** Nombre de rappels à afficher dans la pastille. Absent ou 0 : pas de pastille. */
  badge?: number;
}

/**
 * Icône d'un onglet, avec sa pastille de compteur éventuelle.
 * Le composant ne décide pas des couleurs : le navigateur fournit l'accent
 * quand l'onglet est actif, une couleur discrète sinon (exigence UX).
 */
export function TabBarIcon({ routeName, focused, color, size, badge }: TabBarIconProps) {
  const theme = useAppTheme();
  const icons = tabIcons[routeName];
  const showBadge = badge !== undefined && badge > 0;

  return (
    <View style={styles.container}>
      <Ionicons name={focused ? icons.active : icons.inactive} size={size} color={color} />
      {showBadge && (
        <View style={[styles.badge, { backgroundColor: theme.danger }]}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 28,
    width: 40,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: fs.sm - 2,
    fontWeight: fw.bold,
  },
});
