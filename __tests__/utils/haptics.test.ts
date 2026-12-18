import * as Haptics from 'expo-haptics';

import {
  impactLight,
  impactMedium,
  notifySuccess,
  notifyWarning,
  selectionChanged,
} from '@/utils/haptics';

/**
 * Tests des retours haptiques centralisés : chaque fonction délègue au bon
 * appel d'expo-haptics et ne doit jamais lever, même si le module échoue
 * (pas de vibreur sur l'appareil).
 */
describe('haptics', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('selectionChanged appelle selectionAsync', () => {
    selectionChanged();

    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('impactLight appelle impactAsync avec le style Light', () => {
    impactLight();

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
  });

  it('impactMedium appelle impactAsync avec le style Medium', () => {
    impactMedium();

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
  });

  it('notifySuccess appelle notificationAsync avec le type Success', () => {
    notifySuccess();

    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  });

  it('notifyWarning appelle notificationAsync avec le type Warning', () => {
    notifyWarning();

    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
  });

  it('n’interrompt jamais l’action si le vibreur échoue', async () => {
    // Simulation d'un appareil sans moteur vibreur : les promesses rejettent.
    (Haptics.selectionAsync as jest.Mock).mockRejectedValue(new Error('no vibrator'));
    (Haptics.impactAsync as jest.Mock).mockRejectedValue(new Error('no vibrator'));
    (Haptics.notificationAsync as jest.Mock).mockRejectedValue(new Error('no vibrator'));

    expect(() => selectionChanged()).not.toThrow();
    expect(() => impactLight()).not.toThrow();
    expect(() => impactMedium()).not.toThrow();
    expect(() => notifySuccess()).not.toThrow();
    expect(() => notifyWarning()).not.toThrow();

    // Les promesses rejetées sont rattrapées silencieusement : on laisse un
    // micro-délai pour détecter une éventuelle « unhandled rejection ».
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
