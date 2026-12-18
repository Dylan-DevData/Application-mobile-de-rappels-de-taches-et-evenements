import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/**
 * Tests du hook `useReduceMotion` : lecture de l'état initial du réglage
 * système « Réduire les animations », mise à jour en direct quand l'utilisateur
 * change l'option, et nettoyage de l'écoute au démontage.
 */
describe('useReduceMotion', () => {
  const isReduceMotionEnabled = AccessibilityInfo.isReduceMotionEnabled as jest.Mock;
  const addEventListener = AccessibilityInfo.addEventListener as jest.Mock;

  /** Dernier callback enregistré pour l'événement reduceMotionChanged. */
  let changeListener: ((enabled: boolean) => void) | null = null;

  beforeEach(() => {
    changeListener = null;
    isReduceMotionEnabled.mockReset().mockResolvedValue(false);
    addEventListener.mockReset().mockImplementation((_event, listener) => {
      changeListener = listener as (enabled: boolean) => void;
      return { remove: jest.fn() };
    });
  });

  it('renvoie faux par défaut quand le réglage système est désactivé', async () => {
    const { result } = renderHook(() => useReduceMotion());

    expect(result.current).toBe(false);

    await waitFor(() => {
      expect(isReduceMotionEnabled).toHaveBeenCalledTimes(1);
    });
  });

  it('renvoie vrai quand le réglage système est activé', async () => {
    isReduceMotionEnabled.mockResolvedValue(true);

    const { result } = renderHook(() => useReduceMotion());

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
  });

  it('suit les changements en direct de l’option système', async () => {
    const { result } = renderHook(() => useReduceMotion());

    await waitFor(() => {
      expect(changeListener).not.toBeNull();
    });

    // L'utilisateur active « Réduire les animations » dans les réglages.
    await act(async () => {
      changeListener?.(true);
    });
    expect(result.current).toBe(true);

    // Puis le désactive : les animations reprennent.
    await act(async () => {
      changeListener?.(false);
    });
    expect(result.current).toBe(false);
  });

  it('arrête d’écouter au démontage (désabonnement)', async () => {
    const remove = jest.fn();
    addEventListener.mockImplementation(() => ({ remove }));

    const { unmount } = renderHook(() => useReduceMotion());

    await waitFor(() => {
      expect(addEventListener).toHaveBeenCalledTimes(1);
    });

    unmount();

    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('conserve les animations si la lecture du réglage échoue', async () => {
    isReduceMotionEnabled.mockRejectedValue(new Error('indisponible'));

    const { result } = renderHook(() => useReduceMotion());

    // Rejet rattrapé : la valeur reste faux, jamais de crash.
    await waitFor(() => {
      expect(isReduceMotionEnabled).toHaveBeenCalledTimes(1);
    });
    expect(result.current).toBe(false);
  });
});
