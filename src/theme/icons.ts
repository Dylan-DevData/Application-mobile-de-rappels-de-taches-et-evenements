import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

/**
 * Point unique de définition des icônes (jeu Ionicons).
 * Pour changer d'icône partout à la fois, il suffit de modifier ce fichier.
 */

/** Noms valides dans le jeu Ionicons. */
export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Noms de routes des onglets principaux. */
export type TabRouteName = 'today' | 'upcoming' | 'history' | 'settings';

/** Icônes des onglets : variante pleine quand l'onglet est actif, contour sinon. */
export const tabIcons = {
  today: { active: 'today', inactive: 'today-outline' },
  upcoming: { active: 'calendar', inactive: 'calendar-outline' },
  history: { active: 'checkmark-done', inactive: 'checkmark-done-outline' },
  settings: { active: 'settings', inactive: 'settings-outline' },
} as const satisfies Record<TabRouteName, { active: IconName; inactive: IconName }>;

/** Icônes utilisées hors barre d'onglets. */
export const appIcons = {
  mic: 'mic',
  micOff: 'mic-off',
  add: 'add',
  close: 'close',
  emptyToday: 'sunny-outline',
  emptyUpcoming: 'calendar-outline',
  emptyHistory: 'checkmark-done-outline',
  emptySearch: 'search-outline',
} as const satisfies Record<string, IconName>;
