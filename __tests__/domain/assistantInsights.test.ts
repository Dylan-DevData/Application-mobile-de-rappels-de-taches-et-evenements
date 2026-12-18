import { buildAssistantWelcome, findConflicts, overdueItems, todayItems } from '@/domain/assistantInsights';
import type { Reminder } from '@/domain/types';

const now = new Date(2026, 6, 20, 9, 0).getTime();
function task(id: string, dueAt: number, overrides: Partial<Reminder> = {}): Reminder {
  return { id, title: id, dueAt, notes: null, hasTime: true, recurrence: 'none', weekday: null,
    priority: 'normal', categoryId: null, status: 'active', notificationIds: [], createdAt: 0,
    updatedAt: 0, completedAt: null, ...overrides };
}

describe('accueil de Mr Robot', () => {
  it('personnalise le résumé, compte les tâches et indique la première heure', () => {
    const items = todayItems([task('Dentiste', now + 60 * 60_000), task('Appeler Paul', now + 2 * 60 * 60_000)], now);
    expect(buildAssistantWelcome('Elliot', items, now, 'calm')).toContain('Bonjour Elliot. Tu as 2 tâches aujourd’hui.');
    expect(buildAssistantWelcome('Elliot', items, now, 'calm')).toContain('10:00 : Dentiste');
    expect(buildAssistantWelcome('', [], now, 'calm')).toContain('aucune tâche');
    expect(buildAssistantWelcome('', items, now, 'friendly')).toContain('à ton rythme');
  });

  it('détecte uniquement les heures de début identiques et futures', () => {
    const atTen = now + 60 * 60_000;
    const reminders = [task('A', atTen), task('B', atTen + 20_000), task('C', atTen + 60_000),
      task('D', atTen, { hasTime: false }), task('Passé', now - 1000), task('Terminé', atTen, { status: 'done' })];
    expect(findConflicts(todayItems(reminders, now), now).map((group) => group.map((item) => item.reminder.id))).toEqual([['A', 'B']]);
  });

  it('signale les rappels ponctuels échus mais ignore les répétitions et les rappels terminés', () => {
    const reminders = [task('En attente', now - 1), task('Répété', now - 1000, { recurrence: 'daily' }),
      task('Terminé', now - 1000, { status: 'done' }), task('À venir', now + 1000)];
    expect(overdueItems(reminders, now).map((item) => item.id)).toEqual(['En attente']);
  });
});
