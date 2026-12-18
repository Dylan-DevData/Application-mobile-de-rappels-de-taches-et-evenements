import { addDays, endOfDay, endOfWeek } from 'date-fns';

import type { Reminder } from './types';

/**
 * Regroupement des rappels actifs pour les listes :
 * En retard, Aujourd'hui, Demain, Cette semaine, Sans date, Plus tard.
 * Le domaine renvoie des clés ; les libellés affichés vivent dans i18n.
 */

/** Clés de regroupement, dans l'ordre d'affichage. */
export type ReminderGroupKey = 'overdue' | 'today' | 'tomorrow' | 'thisWeek' | 'undated' | 'later';

/** Un groupe de rappels, vide une fois filtré. */
export interface ReminderGroup {
  key: ReminderGroupKey;
  reminders: Reminder[];
}

/** Ordre d'affichage des groupes. */
const GROUP_ORDER: readonly ReminderGroupKey[] = [
  'overdue',
  'today',
  'tomorrow',
  'thisWeek',
  'undated',
  'later',
];

/** Trie un groupe par échéance croissante (les sans-date par création). */
function sortByDue(reminders: Reminder[]): Reminder[] {
  return [...reminders].sort((a, b) => (a.dueAt ?? a.createdAt) - (b.dueAt ?? b.createdAt));
}

/**
 * Regroupe des rappels actifs par période, à partir de `now`.
 * Les groupes vides sont omis ; les rappels sans date forment un groupe
 * « undated » affiché avant « Plus tard ».
 */
export function groupReminders(reminders: Reminder[], now: Date): ReminderGroup[] {
  const nowMs = now.getTime();
  const todayEnd = endOfDay(now).getTime();
  const tomorrowEnd = endOfDay(addDays(now, 1)).getTime();
  // Semaine française : du lundi au dimanche.
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 }).getTime();

  const buckets: Record<ReminderGroupKey, Reminder[]> = {
    overdue: [],
    today: [],
    tomorrow: [],
    thisWeek: [],
    undated: [],
    later: [],
  };

  for (const reminder of reminders) {
    if (reminder.dueAt === null) {
      buckets.undated.push(reminder);
    } else if (reminder.dueAt < nowMs) {
      buckets.overdue.push(reminder);
    } else if (reminder.dueAt <= todayEnd) {
      buckets.today.push(reminder);
    } else if (reminder.dueAt <= tomorrowEnd) {
      buckets.tomorrow.push(reminder);
    } else if (reminder.dueAt <= weekEnd) {
      buckets.thisWeek.push(reminder);
    } else {
      buckets.later.push(reminder);
    }
  }

  return GROUP_ORDER.map((key) => ({ key, reminders: sortByDue(buckets[key]) })).filter(
    (group) => group.reminders.length > 0,
  );
}
