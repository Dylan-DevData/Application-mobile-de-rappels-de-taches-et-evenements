import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useFullScreenAlarm } from '@/hooks/useFullScreenAlarm';
import { switchAlarmMode } from '@/services/alarmModeService';
import { useSettingsStore } from '@/store/settingsStore';

/**
 * Tests du hook de bascule « Alarme plein écran » (phase 10).
 * La bascule doit : nettoyer les deux planificateurs, enregistrer le
 * réglage, puis réconcilier (replanifier tous les rappels actifs).
 * Les services sont simulés ; le store Zustand est réel.
 */

/** Forme minimale du service simulé, avec sa fonction de réconciliation. */
interface MockService {
  reconcileNotifications: jest.Mock;
}

/** Service simulé partagé, recréé à chaque test. */
let mockService: MockService;

/** Services « en attente » : permet de simuler une bascule lente. */
let mockPendingResolvers: ((service: MockService) => void)[] = [];

/** Services réellement créés, dans l'ordre des appels. */
const mockCreatedServices: MockService[] = [];

/** Mocks des services, injectés via les factories de jest.mock. */
jest.mock('@/services/reminderService', () => ({
  getReminderService: jest.fn(() => {
    if (mockPendingResolvers.length > 0) {
      return new Promise((resolve) => {
        mockPendingResolvers.push(resolve);
      });
    }
    return Promise.resolve(mockCreatedServices[mockCreatedServices.length - 1]);
  }),
}));

jest.mock('@/services/alarmModeService', () => ({
  switchAlarmMode: jest.fn(async () => undefined),
}));

const mockSwitch = switchAlarmMode as jest.Mock;

describe('useFullScreenAlarm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockService = { reconcileNotifications: jest.fn(async () => ({ cancelled: 0, scheduled: 0 })) };
    mockCreatedServices.length = 0;
    mockCreatedServices.push(mockService);
    mockPendingResolvers = [];
    useSettingsStore.setState({ fullScreenAlarm: false });
  });

  it('active le mode : nettoyage, réglage persisté, réconciliation', async () => {
    const { result } = renderHook(() => useFullScreenAlarm());

    await act(async () => {
      await result.current.toggle(true);
    });

    expect(mockSwitch).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().fullScreenAlarm).toBe(true);
    expect(mockService.reconcileNotifications).toHaveBeenCalledTimes(1);
    expect(result.current.enabled).toBe(true);
    expect(result.current.busy).toBe(false);
  });

  it('désactive le mode : même séquence vers le planificateur Expo', async () => {
    useSettingsStore.setState({ fullScreenAlarm: true });
    const { result } = renderHook(() => useFullScreenAlarm());

    await act(async () => {
      await result.current.toggle(false);
    });

    expect(useSettingsStore.getState().fullScreenAlarm).toBe(false);
    expect(mockService.reconcileNotifications).toHaveBeenCalledTimes(1);
  });

  it('refuse un double appui pendant la bascule (busy)', async () => {
    const { result } = renderHook(() => useFullScreenAlarm());

    // On simule une réconciliation lente : le service ne répond pas tout de
    // suite (promesse en attente dans mockPendingResolvers).
    mockPendingResolvers.push(() => undefined);
    const first = act(async () => {
      await result.current.toggle(true);
    });

    await waitFor(() => {
      expect(result.current.busy).toBe(true);
    });

    // Second appui pendant l'opération : il doit être ignoré.
    await act(async () => {
      await result.current.toggle(true);
    });

    // On libère la première bascule, puis on attend sa fin.
    await act(async () => {
      for (const resolve of mockPendingResolvers) {
        resolve(mockService);
      }
    });
    await first;

    expect(mockSwitch).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().fullScreenAlarm).toBe(true);
  });

  it('ne fait rien si la valeur demandée est déjà active', async () => {
    useSettingsStore.setState({ fullScreenAlarm: true });
    const { result } = renderHook(() => useFullScreenAlarm());

    await act(async () => {
      await result.current.toggle(true);
    });

    expect(mockSwitch).not.toHaveBeenCalled();
    expect(mockService.reconcileNotifications).not.toHaveBeenCalled();
  });
});
