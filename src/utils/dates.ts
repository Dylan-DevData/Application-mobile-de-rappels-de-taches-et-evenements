import { addDays, format, isSameDay } from 'date-fns';
import { fr } from 'date-fns/locale';

/**
 * Formatage des dates pour l'affichage.
 * Les libellés lisibles par un humain vivent ici ; les clés de regroupement
 * restent dans `domain/grouping.ts`.
 */

/** Formate l'heure d'une date, par exemple « 08:30 ». */
export function formatTime(epochMs: number): string {
  return format(epochMs, 'HH:mm');
}

/**
 * Formate l'échéance d'un rappel pour une carte :
 * « Aujourd’hui · 08:30 », « Demain · 14:30 », puis « mar. 16 janv. · 09:00 ».
 */
export function formatDueDate(epochMs: number, now: number): string {
  const time = formatTime(epochMs);
  if (isSameDay(epochMs, now)) {
    return `Aujourd’hui · ${time}`;
  }
  if (isSameDay(epochMs, addDays(now, 1))) {
    return `Demain · ${time}`;
  }
  return `${format(epochMs, 'EEE d MMM', { locale: fr })} · ${time}`;
}

/** Formate une date d'historique, par exemple « 15 janvier 2024 à 10:00 ». */
export function formatHistoryDate(epochMs: number): string {
  return format(epochMs, "d MMMM yyyy 'à' HH:mm", { locale: fr });
}

/** Indique si deux instants tombent le même jour calendaire. */
export function isSameCalendarDay(a: number, b: number): boolean {
  return isSameDay(a, b);
}
