/**
 * Palette de couleurs de l'application, déclinée en thème clair et sombre.
 * Source unique de vérité : les écrans et composants ne définissent jamais
 * de couleur en dur, ils passent par `useAppTheme()`.
 */

/** Couleurs des catégories, identiques dans les deux thèmes. */
export const categoryColors = {
  travail: '#4F80E1',
  perso: '#E1913C',
  sante: '#3FB27F',
  etudes: '#8E5BD9',
  autre: '#8A94A6',
} as const;

export type CategoryColorKey = keyof typeof categoryColors;

/** Contrat qu'un thème doit respecter. */
export interface ThemePalette {
  /** Fond des écrans. */
  background: string;
  /** Fond des cartes, barres d'onglets et feuilles modales. */
  surface: string;
  /** Fond des zones discrètes (chips, entrées de saisie). */
  surfaceMuted: string;
  /** Bordures et séparateurs. */
  border: string;
  /** Texte principal. */
  text: string;
  /** Texte secondaire et onglets inactifs. */
  textMuted: string;
  /** Couleur d'accent : onglet actif, boutons principaux, FAB. */
  primary: string;
  /** Variante discrète de l'accent (fonds de sélection). */
  primaryMuted: string;
  /** Texte ou icône posée sur la couleur d'accent. */
  onPrimary: string;
  /** Actions destructrices et badge d'onglet. */
  danger: string;
  /** Confirmation (rappel terminé). */
  success: string;
  /** Avertissements (rappels en retard). */
  warning: string;
}

export const lightTheme: ThemePalette = {
  background: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF0F6',
  border: '#DDE1EA',
  text: '#1C2230',
  textMuted: '#6B7486',
  primary: '#A33137',
  primaryMuted: '#F8E6E5',
  onPrimary: '#FFFFFF',
  danger: '#D64545',
  success: '#2F9E6E',
  warning: '#C77700',
};

export const darkTheme: ThemePalette = {
  background: '#111315',
  surface: '#1C1E21',
  surfaceMuted: '#282B2E',
  border: '#393C40',
  text: '#F4F1EF',
  textMuted: '#B9B2B0',
  primary: '#F1A5A0',
  primaryMuted: '#503033',
  onPrimary: '#2C1012',
  danger: '#E46A6A',
  success: '#5BC08F',
  warning: '#E0A63C',
};
