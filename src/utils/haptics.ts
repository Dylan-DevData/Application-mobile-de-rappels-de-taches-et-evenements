import * as Haptics from 'expo-haptics';

/**
 * Retours haptiques centralisés de l'application.
 * Chaque appel est protégé : l'haptique est un « plus » (matériel absent,
 * permission, émulateur sans moteur vibreur) et ne doit jamais interrompre
 * l'action de l'utilisateur. Tous les fichiers passent par ici pour que le
 * ressenti reste cohérent : léger = navigation et sélection, moyen =
 * action sur un rappel, succès / avertissement = résultat d'une action.
 */

/** Vibration courte et légère : changement d'onglet, sélection. */
export function selectionChanged(): void {
  Haptics.selectionAsync().catch(() => {
    // Pas de vibreur : silencieux.
  });
}

/** Impact léger : appui sur un bouton secondaire, relecture vocale. */
export function impactLight(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {
    // Pas de vibreur : silencieux.
  });
}

/** Impact moyen : action importante sur un rappel (terminer, supprimer). */
export function impactMedium(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {
    // Pas de vibreur : silencieux.
  });
}

/** Notification de succès : rappel créé, terminé, import réussi. */
export function notifySuccess(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {
    // Pas de vibreur : silencieux.
  });
}

/** Notification d'avertissement : action possible mais à confirmer. */
export function notifyWarning(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {
    // Pas de vibreur : silencieux.
  });
}
