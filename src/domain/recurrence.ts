import {
  addDays,
  addMonths,
  getDate,
  getDay,
  getDaysInMonth,
  getHours,
  getMilliseconds,
  getMinutes,
  getSeconds,
  set,
} from 'date-fns';

import type { ReminderRecurrence } from './types';

/** Entrée de calcul de la prochaine occurrence. */
export interface NextOccurrenceInput {
  recurrence: ReminderRecurrence;
  /**
   * Jour de la semaine pour `weekly`, en convention Expo (1 = dimanche …
   * 7 = samedi). Si null, on réutilise le jour de la dernière occurrence.
   */
  weekday: number | null;
  /** Échéance précédente (ou ancrage), en epoch ms. */
  dueAt: number;
}

/**
 * Calcule la prochaine occurrence d'un rappel répétitif, strictement après
 * `from` (l'instant courant, typiquement juste après une notification).
 * Renvoie null pour un rappel unique. L'heure de la journée est conservée.
 */
export function nextOccurrence(input: NextOccurrenceInput, from: number): number | null {
  if (input.recurrence === 'none') {
    return null;
  }
  // L'occurrence déjà programmée est encore future : c'est la prochaine.
  if (input.dueAt > from) {
    return input.dueAt;
  }

  const previous = new Date(input.dueAt);
  const timeOfDay = {
    hours: getHours(previous),
    minutes: getMinutes(previous),
    seconds: getSeconds(previous),
    milliseconds: getMilliseconds(previous),
  };

  switch (input.recurrence) {
    case 'daily': {
      let next = addDays(previous, 1);
      while (next.getTime() <= from) {
        next = addDays(next, 1);
      }
      return next.getTime();
    }
    case 'weekly': {
      // Convention Expo (1 = dimanche) convertie en convention date-fns (0 = dimanche).
      const targetDay = input.weekday !== null ? input.weekday - 1 : getDay(previous);
      let next = addDays(previous, 1);
      while (next.getTime() <= from || getDay(next) !== targetDay) {
        next = addDays(next, 1);
      }
      return next.getTime();
    }
    case 'monthly': {
      // Le quantième de référence est celui de la dernière occurrence : après
      // un mois plus court (31 janvier → 29 février), la suite repart du jour
      // borné (29). Conserver le jour d'origine exigerait une colonne
      // supplémentaire ; l'écart n'apparaît qu'après un mois borné.
      const originalDay = getDate(previous);
      // Avance d'un mois puis restaure le jour, borné au dernier jour du mois
      // cible (années bissextiles comprises).
      const advance = (base: Date): Date => {
        const shifted = addMonths(base, 1);
        return set(shifted, { date: Math.min(originalDay, getDaysInMonth(shifted)), ...timeOfDay });
      };
      let next = advance(previous);
      while (next.getTime() <= from) {
        next = advance(next);
      }
      return next.getTime();
    }
  }
}
