/**
 * Espacements et rayons partagés par toute l'interface.
 * Les valeurs sont volontairement peu nombreuses pour garder un rythme visuel cohérent.
 */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  full: 999,
} as const;

/**
 * Taille minimale d'une zone tactile en points, conformément aux exigences
 * d'accessibilité de l'application (au moins 44 px).
 */
export const minTouchTarget = 44;
