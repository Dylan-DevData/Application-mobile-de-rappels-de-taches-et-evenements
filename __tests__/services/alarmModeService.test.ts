import { createSchedulerForMode, switchAlarmMode } from '@/services/alarmModeService';
import {
  expoNotificationScheduler,
} from '@/services/notificationService';
import { notifeeNotificationScheduler } from '@/services/notifeeScheduler';

/**
 * Tests de la bascule du mode d'alarme (phase 10) : la fabrique renvoie le
 * bon planificateur derrière l'interface commune, et la bascule nettoie les
 * deux systèmes pour ne laisser aucune notification orpheline.
 */

/** Expo-notifications simulé (surface minimale utilisée par le scheduler). */
jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: jest.fn(async () => 'notif-1'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
}));

describe('createSchedulerForMode', () => {
  it('renvoie le planificateur Expo quand le plein écran est désactivé', () => {
    expect(createSchedulerForMode(false)).toBe(expoNotificationScheduler);
  });

  it('renvoie le planificateur Notifee quand le plein écran est activé', () => {
    expect(createSchedulerForMode(true)).toBe(notifeeNotificationScheduler);
  });
});

describe('switchAlarmMode', () => {
  it('annule tout ce que les deux planificateurs avaient programmé', async () => {
    const expoSpy = jest
      .spyOn(expoNotificationScheduler, 'cancelEverything')
      .mockResolvedValue();
    const notifeeSpy = jest
      .spyOn(notifeeNotificationScheduler, 'cancelEverything')
      .mockResolvedValue();

    try {
      await switchAlarmMode();

      expect(expoSpy).toHaveBeenCalledTimes(1);
      expect(notifeeSpy).toHaveBeenCalledTimes(1);
    } finally {
      expoSpy.mockRestore();
      notifeeSpy.mockRestore();
    }
  });

  it('n’échoue pas si un des deux nettoyages lève', async () => {
    const notifeeSpy = jest
      .spyOn(notifeeNotificationScheduler, 'cancelEverything')
      .mockRejectedValue(new Error('module natif indisponible'));

    try {
      await expect(switchAlarmMode()).resolves.toBeUndefined();
    } finally {
      notifeeSpy.mockRestore();
    }
  });
});
