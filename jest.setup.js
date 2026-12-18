/** Préparation de l'environnement de test : mocks des modules natifs. */
require('react-native-gesture-handler/jestSetup');

/**
 * Ionicons charge sa police de manière asynchrone, ce qui provoque des mises à
 * jour hors de `act(...)` dans les tests. On la remplace par un composant vide.
 */
jest.mock('@expo/vector-icons', () => {
  function MockIcon() {
    return null;
  }
  return { Ionicons: MockIcon };
});

jest.mock('expo-haptics', () => ({
  // Les fonctions réelles renvoient des promesses : le mock les imite.
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
}));

/**
 * @notifee/react-native (phase 10, alarme plein écran) : module natif
 * indisponible sous Jest. On simule toute la surface utilisée par
 * `notifeeScheduler` et `useNotifeeAlarmNavigation`.
 */
jest.mock('@notifee/react-native', () => {
  const notifeeMock = {
    createChannel: jest.fn(async () => undefined),
    createTriggerNotification: jest.fn(async () => undefined),
    cancelTriggerNotification: jest.fn(async () => undefined),
    getTriggerNotificationIds: jest.fn(async () => []),
    cancelAllNotifications: jest.fn(async () => undefined),
    getInitialNotification: jest.fn(async () => null),
    onForegroundEvent: jest.fn(() => jest.fn()),
  };
  return {
    __esModule: true,
    default: notifeeMock,
    AndroidImportance: { DEFAULT: 3, HIGH: 4, MAX: 5 },
    RepeatFrequency: { NONE: -1, HOURLY: 0, DAILY: 1, WEEKLY: 2 },
    TriggerType: { TIMESTAMP: 0 },
    EventType: { DELIVERED: 0, PRESS: 1 },
  };
});
