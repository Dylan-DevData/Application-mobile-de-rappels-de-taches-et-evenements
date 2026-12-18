import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Indique si l'utilisateur a activé « Réduire les animations » dans les
 * réglages d'accessibilité du téléphone. Toutes les animations non
 * essentielles de l'application doivent se désactiver quand ce hook
 * renvoie vrai (bonne pratique et exigence du cahier des charges).
 */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // Lecture de l'état initial, puis écoute des changements en direct
    // (l'utilisateur peut activer ou désactiver l'option à tout moment).
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!cancelled) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => {
        // Valeur indisponible (plateforme, tests) : animations conservées.
      });

    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        setReduceMotion(enabled);
      },
    );

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
