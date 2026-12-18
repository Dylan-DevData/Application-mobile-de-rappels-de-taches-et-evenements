import type { Reminder } from '@/domain/types';
import { nextOccurrence } from '@/domain/recurrence';
import { formatTime, isSameCalendarDay } from '@/utils/dates';
import type { AssistantTone } from '@/store/settingsStore';

export interface TodayItem { reminder: Reminder; dueAt: number }

/** Une occurrence par rappel, à partir du début de la journée locale. */
export function todayItems(reminders: Reminder[], now: number): TodayItem[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return reminders.flatMap((reminder) => {
    if (reminder.status !== 'active' || reminder.dueAt === null) return [];
    const dueAt = reminder.recurrence === 'none' ? reminder.dueAt : nextOccurrence({
      recurrence: reminder.recurrence, weekday: reminder.weekday, dueAt: reminder.dueAt,
    }, start.getTime() - 1);
    return dueAt !== null && isSameCalendarDay(dueAt, now) ? [{ reminder, dueAt }] : [];
  }).sort((a, b) => a.dueAt - b.dueAt);
}

/** Conflits d'heure de début uniquement ; l'application ne stocke pas de durée. */
export function findConflicts(items: TodayItem[], now: number): TodayItem[][] {
  const groups = new Map<number, TodayItem[]>();
  for (const item of items) {
    if (!item.reminder.hasTime || item.dueAt < now) continue;
    const minute = Math.floor(item.dueAt / 60_000);
    groups.set(minute, [...(groups.get(minute) ?? []), item]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

/** Les rappels uniques toujours actifs après leur échéance ne sont pas terminés. */
export function overdueItems(reminders: Reminder[], now: number): Reminder[] {
  return reminders.filter((item) => item.status === 'active' && item.recurrence === 'none' &&
    item.dueAt !== null && item.dueAt < now).sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
}

export function buildAssistantWelcome(name: string, items: TodayItem[], now: number, tone: AssistantTone): string {
  const hour = new Date(now).getHours();
  const hello = hour < 6 || hour >= 19 ? 'Bonsoir' : 'Bonjour';
  const greeting = `${hello}${name.trim() ? ` ${name.trim()}` : ''}.`;
  if (items.length === 0) return `${greeting} Tu n’as aucune tâche prévue aujourd’hui.`;
  const first = items.find((item) => item.dueAt >= now) ?? items[0]!;
  const count = items.length === 1 ? 'une tâche' : `${items.length} tâches`;
  const lead = tone === 'direct' ? `Aujourd’hui : ${count}.` : `Tu as ${count} aujourd’hui.`;
  const detail = first.dueAt < now
    ? `La tâche en attente était prévue à ${formatTime(first.dueAt)} : ${first.reminder.title}.`
    : `${items.length === 1 ? 'Elle est prévue' : 'La prochaine est prévue'} à ${formatTime(first.dueAt)} : ${first.reminder.title}.`;
  return `${greeting} ${lead} ${detail}${tone === 'friendly' ? ' On avance à ton rythme.' : ''}`;
}
