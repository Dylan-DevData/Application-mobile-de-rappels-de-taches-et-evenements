import { renderHook } from '@testing-library/react-native';
import type { Reminder } from '@/domain/types';
import { useRouter } from 'expo-router';

import {
  NOTIFICATION_ACTIONS,
  type ReminderNotificationData,
} from '@/services/notificationService';
import type { ReminderService } from '@/services/reminderService';
import { useNotificationResponses } from '@/hooks/useNotificationResponses';

/**
 * Tests du hook de réponses aux notifications avec expo-notifications et
 * expo-router simulés : Terminé, Reporter, et ouverture de l'écran d'alarme.
 */

/** Réponse de notification utilisable dans les tests. */
const mockUseLastNotificationResponse = jest.fn();

jest.mock('expo-notifications', () => {
  const schedule = jest.fn(async () => 'notif-1');
  return {
    AndroidImportance: { MAX: 5 },
    SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly' },
    AndroidNotificationVisibility: { PUBLIC: 'public' },
    scheduleNotificationAsync: schedule,
    cancelScheduledNotificationAsync: jest.fn(async () => undefined),
    getAllScheduledNotificationsAsync: jest.fn(async () => []),
    setNotificationChannelAsync: jest.fn(async () => null),
    setNotificationCategoryAsync: jest.fn(async () => undefined),
    setNotificationHandler: jest.fn(),
    useLastNotificationResponse: () => mockUseLastNotificationResponse(),
  };
});

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

/** Service simulé : mémorise les appels effectués par le hook. */
function createFakeService(): jest.Mocked<
  Pick<ReminderService, 'completeReminder' | 'snoozeReminder'>
> {
  return {
    completeReminder: jest.fn<Promise<Reminder | null>, [id: string]>(async () => null),
    snoozeReminder: jest.fn<Promise<Reminder | null>, [id: string, minutes: number]>(
      async () => null,
    ),
  };
}

/**
 * Le hook n'utilise que completeReminder et snoozeReminder : on ne simule
 * qu'eux, et on caste vers le type complet pour l'injection.
 */
function asService(
  partial: jest.Mocked<Pick<ReminderService, 'completeReminder' | 'snoozeReminder'>>,
): ReminderService {
  return partial as unknown as ReminderService;
}

/** Réponse de notification de fabrication. */
function makeResponse(
  actionIdentifier: string,
  reminderId = 'reminder-1',
): {
  actionIdentifier: string;
  notification: { request: { content: { data: ReminderNotificationData } } };
} {
  return {
    actionIdentifier,
    notification: {
      request: { content: { data: { reminderId } } },
    },
  };
}

describe('useNotificationResponses', () => {
  const push = jest.fn();
  let service: jest.Mocked<Pick<ReminderService, 'completeReminder' | 'snoozeReminder'>>;

  beforeEach(() => {
    jest.clearAllMocks();
    service = createFakeService();
    (useRouter as jest.Mock).mockReturnValue({ push });
  });

  it('ne fait rien tant qu\u2019aucune réponse n\u2019est arrivée', () => {
    mockUseLastNotificationResponse.mockReturnValue(null);

    renderHook(() => useNotificationResponses(asService(service)));

    expect(service.completeReminder).not.toHaveBeenCalled();
    expect(service.snoozeReminder).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('ne fait rien si le service n\u2019est pas encore chargé', () => {
    mockUseLastNotificationResponse.mockReturnValue(
      makeResponse(NOTIFICATION_ACTIONS.DONE),
    );

    renderHook(() => useNotificationResponses(null));

    expect(service.completeReminder).not.toHaveBeenCalled();
  });

  it('complète le rappel sur l\u2019action Terminé', () => {
    mockUseLastNotificationResponse.mockReturnValue(
      makeResponse(NOTIFICATION_ACTIONS.DONE, 'reminder-42'),
    );

    renderHook(() => useNotificationResponses(asService(service)));

    expect(service.completeReminder).toHaveBeenCalledWith('reminder-42');
    expect(push).not.toHaveBeenCalled();
  });

  it('reporte de 10 minutes sur l\u2019action Reporter', () => {
    mockUseLastNotificationResponse.mockReturnValue(
      makeResponse(NOTIFICATION_ACTIONS.SNOOZE_10),
    );

    renderHook(() => useNotificationResponses(asService(service)));

    expect(service.snoozeReminder).toHaveBeenCalledWith('reminder-1', 10);
    expect(push).not.toHaveBeenCalled();
  });

  it('ouvre l\u2019écran d\u2019alarme au toucher simple sur la notification', () => {
    mockUseLastNotificationResponse.mockReturnValue(
      makeResponse('expo.modules.notifications.actions.DEFAULT'),
    );

    renderHook(() => useNotificationResponses(asService(service)));

    expect(push).toHaveBeenCalledWith({ pathname: '/alarm/[id]', params: { id: 'reminder-1' } });
  });

  it('ouvre le bilan demandé depuis une notification de Mr Robot', () => {
    mockUseLastNotificationResponse.mockReturnValue({
      actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
      notification: { request: { content: { data: { dailyRoute: 'evening' } } } },
    });
    renderHook(() => useNotificationResponses(asService(service)));
    expect(push).toHaveBeenCalledWith({ pathname: '/daily', params: { view: 'evening' } });
    expect(service.completeReminder).not.toHaveBeenCalled();
  });

  it('ignore une notification sans identifiant de rappel', () => {
    mockUseLastNotificationResponse.mockReturnValue({
      actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
      notification: { request: { content: { data: {} } } },
    });

    renderHook(() => useNotificationResponses(asService(service)));

    expect(push).not.toHaveBeenCalled();
    expect(service.completeReminder).not.toHaveBeenCalled();
  });
});
