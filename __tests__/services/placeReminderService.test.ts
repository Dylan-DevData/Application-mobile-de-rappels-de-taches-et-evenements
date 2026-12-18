import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { addPlaceReminder, findPlace, reconcilePlaceReminders, removePlaceReminder } from '@/services/placeReminderService';
import type { PlaceReminder } from '@/services/dailyDataService';

let mockPlaces: PlaceReminder[] = [];
let mockTask: (event: { data?: unknown; error?: unknown }) => Promise<void>;
jest.mock('expo-task-manager', () => ({ defineTask: (_name: string, handler: typeof mockTask) => { mockTask = handler; } }));
jest.mock('expo-location', () => ({
  GeofencingEventType: { Enter: 1, Exit: 2 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestBackgroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getBackgroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  geocodeAsync: jest.fn(async () => [{ latitude: 4, longitude: 9 }]),
  reverseGeocodeAsync: jest.fn(async () => [{ street: 'Marché', city: 'Douala' }]),
  startGeofencingAsync: jest.fn(async () => undefined),
  hasStartedGeofencingAsync: jest.fn(async () => true),
  stopGeofencingAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'sent'),
}));
jest.mock('@/services/dailyDataService', () => ({
  getDailyDataService: jest.fn(async () => ({
    read: () => ({ places: mockPlaces }),
    setPlaces: (places: PlaceReminder[]) => { mockPlaces = places; },
    claimPlace: (id: string) => {
      const place = mockPlaces.find((item) => item.id === id && item.armed) ?? null;
      if (place) mockPlaces = mockPlaces.map((item) => item.id === id ? { ...item, armed: false } : item);
      return place;
    },
    setPlaceArmed: (id: string, armed: boolean) => { mockPlaces = mockPlaces.map((item) => item.id === id ? { ...item, armed } : item); },
  })),
}));
jest.mock('@/services/dailyNotificationService', () => ({ requestDailyNotifications: jest.fn(async () => true) }));

describe('rappel à un lieu', () => {
  beforeEach(() => { jest.clearAllMocks(); mockPlaces = []; });
  it('cherche une adresse puis demande une permission arrière-plan seulement à la confirmation', async () => {
    const place = await findPlace('Marché Douala');
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(place.label).toContain('Douala');
    await addPlaceReminder('Acheter du riz', place);
    expect(Location.requestBackgroundPermissionsAsync).toHaveBeenCalled();
    expect(Location.startGeofencingAsync).toHaveBeenCalledWith(expect.any(String), [expect.objectContaining({ latitude: 4, longitude: 9, radius: 150 })]);
    expect(mockPlaces[0]?.armed).toBe(true);
  });
  it('déclenche une seule notification à l’entrée et permet la suppression', async () => {
    await addPlaceReminder('Acheter du riz', { latitude: 4, longitude: 9, label: 'Marché' });
    const id = mockPlaces[0]!.id;
    await mockTask({ data: { eventType: 1, region: { identifier: id } } });
    await mockTask({ data: { eventType: 1, region: { identifier: id } } });
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockPlaces[0]?.armed).toBe(false);
    expect(Location.stopGeofencingAsync).toHaveBeenCalled();
    await removePlaceReminder(id);
    expect(mockPlaces).toEqual([]);
  });
  it('arrête la surveillance lorsque la permission a été retirée', async () => {
    (Location.getBackgroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    expect(await reconcilePlaceReminders()).toBe(false);
    expect(Location.stopGeofencingAsync).toHaveBeenCalled();
    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
  });
  it('ne mémorise pas un lieu quand la permission arrière-plan est refusée', async () => {
    (Location.requestBackgroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    await expect(addPlaceReminder('Acheter', { latitude: 4, longitude: 9, label: 'Marché' })).rejects.toThrow(/arrière-plan/);
    expect(mockPlaces).toEqual([]);
    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
  });
});
