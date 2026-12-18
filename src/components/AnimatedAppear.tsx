import { useEffect, useRef } from 'react';
import { Animated, View, type ViewStyle } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/** Props du conteneur animé à l'apparition. */
export interface AnimatedAppearProps {
  children: React.ReactNode;
  /** Délai avant le démarrage (ms), pour créer un effet de cascade. */
  delay?: number;
  /** Styles additionnels sur le conteneur. */
  style?: ViewStyle;
}

/**
 * Conteneur qui fait apparaître son contenu en fondu avec une légère
 * montée (220 ms), utilisé pour les cartes des listes et les écrans.
 * Respecte « Réduire les animations » : quand l'option système est active,
 * le contenu est affiché immédiatement, sans animation.
 * L'API Animated de React Native est utilisée (driver natif) : aucune
 * sollicitation du thread JavaScript, fluide sur téléphone d'entrée de gamme.
 */
export function AnimatedAppear({ children, delay = 0, style }: AnimatedAppearProps) {
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    if (reduceMotion) {
      // Affichage immédiat : on amène les valeurs à leur état final.
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        delay,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => {
      animation.stop();
    };
  }, [reduceMotion, opacity, translateY, delay]);

  if (reduceMotion) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
