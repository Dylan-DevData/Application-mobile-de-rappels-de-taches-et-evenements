import { useColorScheme } from 'react-native';

import { darkTheme, lightTheme, type ThemePalette } from './colors';
import { useSettingsStore, type ThemePreference } from '@/store/settingsStore';

/**
 * Résout la préférence de thème en mode concret.
 * Fonction pure, facile à tester : 'system' suit le réglage de l'OS,
 * sinon la préférence explicite gagne.
 */
export function resolveColorScheme(
  preference: ThemePreference,
  systemScheme: string | null | undefined,
): 'light' | 'dark' {
  if (preference === 'system') {
    return systemScheme === 'dark' ? 'dark' : 'light';
  }
  return preference;
}

/** Palette active selon le réglage utilisateur et le thème système. */
export function useAppTheme(): ThemePalette {
  const preference = useSettingsStore((state) => state.theme);
  const systemScheme = useColorScheme();
  const scheme = resolveColorScheme(preference, systemScheme);
  return scheme === 'dark' ? darkTheme : lightTheme;
}

/** Indique si le thème sombre est actuellement affiché (pour StatusBar, etc.). */
export function useIsDarkTheme(): boolean {
  const preference = useSettingsStore((state) => state.theme);
  const systemScheme = useColorScheme();
  return resolveColorScheme(preference, systemScheme) === 'dark';
}
