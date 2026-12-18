import { render, screen } from '@testing-library/react-native';
import { Animated, Text } from 'react-native';

import { AnimatedAppear } from '@/components/AnimatedAppear';
import { useReduceMotion } from '@/hooks/useReduceMotion';

// Le hook est mocké pour piloter le réglage « Réduire les animations » depuis
// les tests. La factory crée la fonction elle-même (règle jest.mock).
jest.mock('@/hooks/useReduceMotion', () => ({
  useReduceMotion: jest.fn((): boolean => false),
}));

const mockUseReduceMotion = useReduceMotion as jest.Mock;

/** Petit contenu de test : un simple texte. */
function Contenu() {
  return <Text>carte de rappel</Text>;
}

/**
 * Tests du conteneur d'apparition animé : rendu des enfants dans le cas
 * normal (Animated.View) et affichage immédiat sans animation quand
 * « Réduire les animations » est actif.
 */
describe('AnimatedAppear', () => {
  beforeEach(() => {
    mockUseReduceMotion.mockReset().mockReturnValue(false);
  });

  it('affiche ses enfants quand les animations sont autorisées', () => {
    render(
      <AnimatedAppear>
        <Contenu />
      </AnimatedAppear>,
    );

    expect(screen.getByText('carte de rappel')).toBeOnTheScreen();
  });

  it('affiche ses enfants immédiatement quand « Réduire les animations » est actif', () => {
    mockUseReduceMotion.mockReturnValue(true);

    render(
      <AnimatedAppear>
        <Contenu />
      </AnimatedAppear>,
    );

    // Les enfants sont rendus (aucune animation ne les masque).
    expect(screen.getByText('carte de rappel')).toBeOnTheScreen();
    // Dans ce mode le composant renvoie une View simple, pas Animated.View.
    expect(screen.UNSAFE_queryByType(Animated.View)).toBeNull();
  });

  it('accepte un délai de cascade sans faire échouer le rendu', () => {
    render(
      <AnimatedAppear delay={150}>
        <Contenu />
      </AnimatedAppear>,
    );

    expect(screen.getByText('carte de rappel')).toBeOnTheScreen();
  });
});
