/**
 * Typographie de l'application.
 * L'application respecte la taille de police système : ne jamais fixer
 * `allowFontScaling={false}` ; les tailles ci-dessous servent de base relative.
 */
export const fontSize = {
  xs: 11,
  sm: 13,
  md: 16,
  lg: 20,
  xl: 26,
  xxl: 34,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;
