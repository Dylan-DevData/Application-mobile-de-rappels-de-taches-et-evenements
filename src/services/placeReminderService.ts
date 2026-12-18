import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import { getDailyDataService, type PlaceReminder, type createDailyDataService } from './dailyDataService';
import { createId } from '@/utils/ids';
import { requestDailyNotifications } from './dailyNotificationService';

const TASK = 'mr-robot-place-reminders';

/** Le système réveille cette tâche au passage dans une zone enregistrée. */
TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(TASK, async ({ data, error }) => {
  if (error || data?.eventType !== Location.GeofencingEventType.Enter || !data.region.identifier) return;
  const service = await getDailyDataService();
  const place = service.claimPlace(data.region.identifier);
  if (!place) return;
  // La réservation atomique évite deux alertes pour le même lieu.
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Mr Robot', body: place.title, sound: 'default', data: { dailyRoute: 'places' } }, trigger: null,
    });
  } catch {
    service.setPlaceArmed(place.id, true);
    return;
  }
  // Une zone déjà déclenchée ne doit plus continuer à être surveillée.
  // Si la désinscription échoue, la note reste déclenchée pour éviter les doublons.
  await registerRegions(service.read().places).catch(() => undefined);
});

export async function findPlace(address: string): Promise<{ latitude: number; longitude: number; label: string }> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('La localisation est nécessaire pour chercher un lieu.');
  const results = await Location.geocodeAsync(address);
  const first = results[0];
  if (!first) throw new Error('Lieu introuvable. Essaie une adresse plus précise.');
  const labels = await Location.reverseGeocodeAsync(first).catch(() => []);
  const result = labels[0];
  const label = result ? [result.streetNumber, result.street, result.city, result.region, result.country].filter(Boolean).join(' ') : address;
  return { latitude: first.latitude, longitude: first.longitude, label: label || address };
}

/** Réapplique seulement les lieux confirmés si les permissions sont encore valides. */
export async function reconcilePlaceReminders(store?: ReturnType<typeof createDailyDataService>): Promise<boolean> {
  const foreground = await Location.getForegroundPermissionsAsync();
  const background = await Location.getBackgroundPermissionsAsync();
  if (!foreground.granted || !background.granted) {
    if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
    return false;
  }
  await registerRegions((store ?? await getDailyDataService()).read().places);
  return true;
}

async function registerRegions(places: PlaceReminder[]): Promise<void> {
  const active = places.filter((place) => place.armed);
  if (active.length > 20) throw new Error('Au maximum 20 lieux actifs peuvent être surveillés.');
  if (!active.length) {
    if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
    return;
  }
  await Location.startGeofencingAsync(TASK, active.map((place) => ({
    identifier: place.id, latitude: place.latitude, longitude: place.longitude, radius: place.radius,
    notifyOnEnter: true, notifyOnExit: false,
  })));
}

/** L'appel est explicite : aucune localisation arrière-plan avant confirmation. */
export async function addPlaceReminder(title: string, place: { latitude: number; longitude: number; label: string }): Promise<void> {
  if (!title.trim()) throw new Error('Indique ce que je dois te rappeler.');
  if (!(await Location.requestForegroundPermissionsAsync()).granted || !(await Location.requestBackgroundPermissionsAsync()).granted) {
    throw new Error('La localisation en arrière-plan est nécessaire pour cette fonction.');
  }
  if (!(await requestDailyNotifications())) {
    throw new Error('Les notifications doivent être autorisées.');
  }
  const service = await getDailyDataService();
  const old = service.read().places;
  const next = [...old, { id: createId(), title: title.trim(), address: place.label, latitude: place.latitude,
    longitude: place.longitude, radius: 150, armed: true }];
  // Enregistrer avant la surveillance pour que le premier événement trouve le rappel.
  service.setPlaces(next);
  try { await registerRegions(next); } catch (error) { service.setPlaces(old); throw error; }
}

export async function removePlaceReminder(id: string): Promise<void> {
  const service = await getDailyDataService();
  const next = service.read().places.filter((item) => item.id !== id);
  await registerRegions(next);
  service.setPlaces(next);
}
