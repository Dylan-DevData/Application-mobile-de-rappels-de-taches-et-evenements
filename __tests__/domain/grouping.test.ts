import { groupReminders } from '@/domain/grouping';
import type { Reminder } from '@/domain/types';

/** Instant de référence fixe : lundi 15 janvier 2024, 10h00. */
const NOW = new Date(2024, 0, 15, 10, 0, 0);

/** Rappels sans date : epoch ms d'une date locale en 2024. */
function ms(month: number, day: number, hour: number, minute = 0): number {
  return new Date(2024, month - 1, day, hour, minute, 0, 0).getTime();
}

/** Construit un rappel minimal avec un identifiant et une échéance. */
function buildReminder(id: string, dueAt: number | null): Reminder {
  const now = 1_700_000_000_000;
  return {
    id,
    title: `Rappel ${id}`,
    notes: null,
    dueAt,
    hasTime: dueAt !== null,
    recurrence: 'none',
    weekday: null,
    priority: 'normal',
    categoryId: null,
    status: 'active',
    notificationIds: [],
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

describe('domain/grouping', () => {
  it('place chaque rappel dans le bon groupe', () => {
    const groups = groupReminders(
      [
        buildReminder('hier', ms(1, 14, 9)),
        buildReminder('trop-tard', ms(1, 15, 8)),
        buildReminder('ce-soir', ms(1, 15, 12)),
        buildReminder('demain', ms(1, 16, 9)),
        buildReminder('jeudi', ms(1, 18, 9)),
        buildReminder('dimanche', ms(1, 21, 18)),
        buildReminder('semaine-prochaine', ms(1, 22, 9)),
        buildReminder('sans-date', null),
      ],
      NOW,
    );

    expect(groups.map((group) => group.key)).toEqual([
      'overdue',
      'today',
      'tomorrow',
      'thisWeek',
      'undated',
      'later',
    ]);
    expect(groups.find((group) => group.key === 'overdue')?.reminders.map((r) => r.id)).toEqual([
      'hier',
      'trop-tard',
    ]);
    expect(groups.find((group) => group.key === 'thisWeek')?.reminders.map((r) => r.id)).toEqual([
      'jeudi',
      'dimanche',
    ]);
    expect(groups.find((group) => group.key === 'later')?.reminders.map((r) => r.id)).toEqual([
      'semaine-prochaine',
    ]);
  });

  it('classe en retard tout ce qui précède maintenant, même aujourd’hui', () => {
    const groups = groupReminders([buildReminder('r', ms(1, 15, 8))], NOW);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe('overdue');
  });

  it('inclut la fin de la journée dans « aujourd’hui »', () => {
    const groups = groupReminders([buildReminder('r', ms(1, 15, 23, 59))], NOW);
    expect(groups[0]?.key).toBe('today');
  });

  it('termine « cette semaine » le dimanche, semaine commençant lundi', () => {
    const groups = groupReminders(
      [buildReminder('dimanche-soir', ms(1, 21, 23, 59)), buildReminder('lundi-suivant', ms(1, 22, 0))],
      NOW,
    );
    expect(groups.map((group) => group.key)).toEqual(['thisWeek', 'later']);
  });

  it('trie chaque groupe par échéance croissante', () => {
    const groups = groupReminders(
      [buildReminder('b', ms(1, 15, 12)), buildReminder('a', ms(1, 15, 11))],
      NOW,
    );
    expect(groups[0]?.reminders.map((reminder) => reminder.id)).toEqual(['a', 'b']);
  });

  it('omet les groupes vides et renvoie une liste vide sans rappels', () => {
    expect(groupReminders([], NOW)).toEqual([]);
  });
});
