import { addDays, addMonths, getDay, getDaysInMonth, set } from 'date-fns';
import { fr as chronoFr } from 'chrono-node';

import type { ReminderPriority, ReminderRecurrence } from './types';
import { nextOccurrence } from './recurrence';

/**
 * Compréhension des phrases de rappel en français, sans LLM.
 *
 * Stratégie :
 * 1. on retire les formules d'introduction (« rappelle-moi de », « je dois »…) ;
 * 2. on détecte la priorité (« urgent », « important ») ;
 * 3. on détecte les répétitions (« chaque lundi », « tous les jours ») ;
 * 4. on interprète nous-mêmes les jours de semaine (« lundi à 8h ») et les
 *    jours du mois (« le 15 à 9h ») : chrono-node les interprète parfois au
 *    passé, ce qui n'est jamais ce qu'attend l'utilisateur ;
 * 5. on laisse chrono-node (locale fr) gérer le reste : « demain 14h30 »,
 *    « dans 2 heures », « à 20h ».
 *
 * Si aucune heure n'est donnée, l'heure par défaut des options est appliquée
 * et `hasTime` reste à false : l'aperçu affiche un indicateur « heure estimée ».
 */

/** Résultat de l'analyse d'une phrase saisie par l'utilisateur. */
export interface ParsedReminder {
  /** Titre nettoyé : formules, date et répétition retirées, première lettre en majuscule. */
  title: string;
  /** Échéance en epoch ms, ou null si aucune date n'a été comprise. */
  dueAt: number | null;
  /** Vrai si la phrase donnait une heure explicite. */
  hasTime: boolean;
  recurrence: ReminderRecurrence;
  /** Jour de la semaine (1 = dimanche … 7 = samedi) pour la répétition hebdomadaire. */
  weekday: number | null;
  priority: ReminderPriority;
}

/** Options d'analyse. */
export interface ParseOptions {
  /** Instant de référence (généralement maintenant). */
  now: Date;
  /** Heure par défaut, appliquée quand la phrase n'en donne pas. */
  defaultHour: number;
  /** Minutes de l'heure par défaut. */
  defaultMinute: number;
}

/** Formules d'introduction retirées du titre. */
const INTRO_PATTERNS: readonly RegExp[] = [
  /^rappelles?[-\s]+moi\s+(?:de\s+|d'|que\s+)/i,
  /^n'oublie\s+pas\s+(?:de\s+|d')/i,
  /^il\s+faut\s+que\s+je\s+/i,
  /^je\s+dois\s+/i,
  /^pense\s+(?:à|a)\s+/i,
  /^rappelles?[-\s]+moi$/i,
];

/** Mots qui font passer un rappel en priorité haute. */
const HIGH_PRIORITY_PATTERN = /\b(?:urgent(?:ement)?|important(?:e)?|prioritaire)\b/i;

/** Jours de la semaine en français, vers la convention Expo (1 = dimanche). */
const DAY_NAME_TO_WEEKDAY: Record<string, number> = {
  dimanche: 1,
  lundi: 2,
  mardi: 3,
  mercredi: 4,
  jeudi: 5,
  vendredi: 6,
  samedi: 7,
};

const DAY_NAMES = Object.keys(DAY_NAME_TO_WEEKDAY).join('|');

/** « chaque lundi », « tous les samedis » — le jour est nommé. */
const RECURRENCE_WEEKLY_NAMED = new RegExp(
  `\\b(?:chaque|tous les|toutes les)\\s+(${DAY_NAMES})s?\\b`,
  'i',
);
/** « chaque mois », « tous les mois ». */
const RECURRENCE_MONTHLY = /\b(?:chaque|tous les|toutes les)\s+mois\b/i;
/** « chaque semaine », « toutes les semaines » (sans jour précis). */
const RECURRENCE_WEEKLY_GENERIC = /\b(?:chaque|tous les|toutes les)\s+semaines?\b/i;
/** « tous les jours », « chaque matin », « chaque soir ». */
const RECURRENCE_DAILY = /\b(?:chaque|tous les|toutes les)\s+(?:jours?|journ[ée]es?|matins?|soirs?)\b/i;

/** « lundi à 8h », « samedis » — jour de la semaine, avec heure facultative. */
const WEEKDAY_PATTERN = new RegExp(
  `\\b(${DAY_NAMES})s?\\b(?:\\s+(?:à|a)\\s+(\\d{1,2})\\s*h\\s*(\\d{2})?)?`,
  'i',
);

/** « le 15 à 9h », « le 1er », « le 20 » — jour du mois, avec heure facultative. */
const DAY_OF_MONTH_PATTERN = /\ble\s+(\d{1,2})(?:er)?(?:\s+(?:à|a)\s+(\d{1,2})\s*h\s*(\d{2})?)?\b/i;

/** Heure « 8h30 » / « 14 h 05 » hors jour, gérée par chrono-node en dernier recours. */

/** Retire les formules d'introduction du début de la phrase (jusqu'à trois passages). */
function stripIntroFormulas(text: string): string {
  let current = text.trim();
  for (let round = 0; round < 3; round += 1) {
    let next = current;
    for (const pattern of INTRO_PATTERNS) {
      next = next.replace(pattern, '');
    }
    if (next === current) {
      return current;
    }
    current = next.trim();
  }
  return current;
}

/** Résultat de la détection de répétition. */
interface ExtractedRecurrence {
  text: string;
  recurrence: ReminderRecurrence;
  weekday: number | null;
}

/** Détecte et retire la formule de répétition de la phrase. */
function extractRecurrence(text: string): ExtractedRecurrence {
  const removeMatch = (match: RegExpExecArray): string =>
    `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`;

  const named = RECURRENCE_WEEKLY_NAMED.exec(text);
  if (named && named[1] !== undefined) {
    return {
      text: removeMatch(named).trim(),
      recurrence: 'weekly',
      weekday: DAY_NAME_TO_WEEKDAY[named[1].toLowerCase()] ?? null,
    };
  }
  const monthly = RECURRENCE_MONTHLY.exec(text);
  if (monthly) {
    return { text: removeMatch(monthly).trim(), recurrence: 'monthly', weekday: null };
  }
  const weeklyGeneric = RECURRENCE_WEEKLY_GENERIC.exec(text);
  if (weeklyGeneric) {
    return { text: removeMatch(weeklyGeneric).trim(), recurrence: 'weekly', weekday: null };
  }
  const daily = RECURRENCE_DAILY.exec(text);
  if (daily) {
    return { text: removeMatch(daily).trim(), recurrence: 'daily', weekday: null };
  }
  return { text, recurrence: 'none', weekday: null };
}

/** Heure en minutes, bornée à des valeurs valides. */
function boundedHour(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (Number.isNaN(parsed) || parsed < 0) return 0;
  return Math.min(parsed, 23);
}

function boundedMinute(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (Number.isNaN(parsed) || parsed < 0) return 0;
  return Math.min(parsed, 59);
}

/**
 * Prochaine date tombant le jour de semaine demandé, strictement après `now`.
 * « lundi à 8h » dit un lundi à 10h renvoie donc le lundi suivant.
 */
function nextDateForWeekday(targetWeekday: number, hour: number, minute: number, now: Date): Date {
  const targetDay = targetWeekday - 1;
  let candidate = set(now, {
    hours: hour,
    minutes: minute,
    seconds: 0,
    milliseconds: 0,
  });
  while (candidate.getTime() <= now.getTime() || getDay(candidate) !== targetDay) {
    candidate = addDays(candidate, 1);
  }
  return candidate;
}

/**
 * Prochaine date tombant le jour du mois demandé, à l'heure demandée.
 * « le 15 » dit le 15 à 10h reste aujourd'hui, même si l'heure est déjà
 * passée (le rappel apparaîtra « En retard ») ; un jour déjà passé décale
 * au mois suivant ; un jour inexistant (31 en février) est borné au dernier
 * jour du mois.
 */
function nextDateForDayOfMonth(day: number, hour: number, minute: number, now: Date): Date {
  const today = now.getDate();
  const thisMonth = Math.min(day, getDaysInMonth(now));
  const time = {
    hours: hour,
    minutes: minute,
    seconds: 0,
    milliseconds: 0,
  };
  if (thisMonth > today) {
    return set(now, { date: thisMonth, ...time });
  }
  if (thisMonth === today) {
    return set(now, time);
  }
  const nextMonth = addMonths(now, 1);
  return set(nextMonth, { date: Math.min(day, getDaysInMonth(nextMonth)), ...time });
}

/** Nettoie le titre : espaces, séparateurs orphelins, majuscule initiale. */
function cleanTitle(raw: string): string {
  let cleaned = raw.replace(/\s+/g, ' ').replace(/([,;:])\s*\1/g, '$1').trim();
  // Supprime toute ponctuation résiduelle en début ou fin de titre.
  cleaned = cleaned.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
  if (!cleaned) {
    return '';
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Analyse une phrase en français et en déduit un brouillon de rappel.
 * Ne connaît rien à React ni Expo : facilement testable.
 */
export function parseReminder(text: string, options: ParseOptions): ParsedReminder {
  // Normalise les apostrophes typographiques (’) vers l'apostrophe droite (')
  // pour que les règles de reconnaissance fonctionnent dans tous les cas.
  let working = stripIntroFormulas(text.replace(/[\u2019\u02BC]/g, "'"));

  let priority: ReminderPriority = 'normal';
  if (HIGH_PRIORITY_PATTERN.test(working)) {
    priority = 'high';
    working = working.replace(HIGH_PRIORITY_PATTERN, ' ');
  }

  const recurrenceInfo = extractRecurrence(working);
  working = recurrenceInfo.text;

  let dueAt: number | null = null;
  let hasTime = false;
  let titleSource = working;

  // Jour de la semaine explicite : règle maison, toujours interprétée au futur.
  const weekdayMatch = WEEKDAY_PATTERN.exec(working);
  if (weekdayMatch && weekdayMatch[1] !== undefined) {
    const weekday = DAY_NAME_TO_WEEKDAY[weekdayMatch[1].toLowerCase()] ?? null;
    if (weekday !== null) {
      const hour =
        weekdayMatch[2] !== undefined
          ? boundedHour(weekdayMatch[2])
          : options.defaultHour;
      const minute =
        weekdayMatch[3] !== undefined
          ? boundedMinute(weekdayMatch[3])
          : options.defaultMinute;
      dueAt = nextDateForWeekday(weekday, hour, minute, options.now).getTime();
      hasTime = weekdayMatch[2] !== undefined;
      working = `${working.slice(0, weekdayMatch.index)} ${working.slice(
        weekdayMatch.index + weekdayMatch[0].length,
      )}`;
      titleSource = working;
    }
  }

  // Jour du mois explicite (« le 15 à 9h ») : règle maison, chrono-node lit
  // « 15 » comme une heure dans ce contexte.
  const dayOfMonthMatch = DAY_OF_MONTH_PATTERN.exec(working);
  if (dueAt === null && dayOfMonthMatch && dayOfMonthMatch[1] !== undefined) {
    const day = Number.parseInt(dayOfMonthMatch[1], 10);
    const hour =
      dayOfMonthMatch[2] !== undefined ? boundedHour(dayOfMonthMatch[2]) : options.defaultHour;
    const minute =
      dayOfMonthMatch[3] !== undefined ? boundedMinute(dayOfMonthMatch[3]) : options.defaultMinute;
    dueAt = nextDateForDayOfMonth(day, hour, minute, options.now).getTime();
    hasTime = dayOfMonthMatch[2] !== undefined;
    working = `${working.slice(0, dayOfMonthMatch.index)} ${working.slice(
      dayOfMonthMatch.index + dayOfMonthMatch[0].length,
    )}`;
    titleSource = working;
  }

  // Le reste : « demain 14h30 », « dans 2 heures », « à 20h »…
  if (dueAt === null) {
    const parsed = chronoFr.casual.parse(working, options.now);
    const first = parsed[0];
    if (first) {
      hasTime = first.start.isCertain('hour');
      let date = first.start.date();
      if (!hasTime) {
        date = set(date, {
          hours: options.defaultHour,
          minutes: options.defaultMinute,
          seconds: 0,
          milliseconds: 0,
        });
      }
      dueAt = date.getTime();
      titleSource = `${working.slice(0, first.index)} ${working.slice(
        first.index + first.text.length,
      )}`;
    }
  }

  // Première occurrence d'un rappel répétitif déjà passée : on avance.
  if (
    recurrenceInfo.recurrence !== 'none' &&
    dueAt !== null &&
    dueAt <= options.now.getTime()
  ) {
    dueAt =
      nextOccurrence(
        {
          recurrence: recurrenceInfo.recurrence,
          weekday: recurrenceInfo.weekday,
          dueAt,
        },
        options.now.getTime(),
      ) ?? dueAt;
  }

  // Répétition sans aucune date dans la phrase : on ancre au prochain passage,
  // à l'heure par défaut.
  if (dueAt === null && recurrenceInfo.recurrence !== 'none') {
    const base = set(options.now, {
      hours: options.defaultHour,
      minutes: options.defaultMinute,
      seconds: 0,
      milliseconds: 0,
    });
    dueAt =
      nextOccurrence(
        {
          recurrence: recurrenceInfo.recurrence,
          weekday: recurrenceInfo.weekday,
          dueAt: base.getTime(),
        },
        options.now.getTime(),
      ) ?? base.getTime();
  }

  return {
    title: cleanTitle(titleSource),
    dueAt,
    hasTime,
    recurrence: recurrenceInfo.recurrence,
    weekday: recurrenceInfo.weekday,
    priority,
  };
}
