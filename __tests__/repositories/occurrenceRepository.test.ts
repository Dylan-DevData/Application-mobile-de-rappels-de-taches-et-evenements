import type { SQLiteDatabase } from 'expo-sqlite';

import type { Occurrence, Reminder } from '@/domain/types';
import { createOccurrenceRepository } from '@/repositories/occurrenceRepository';
import { createReminderRepository } from '@/repositories/reminderRepository';
import { createTestDatabase } from '../helpers/testDb';

/** Occurrence d'exemple. */
function buildOccurrence(overrides: Partial<Occurrence> = {}): Occurrence {
  return {
    id: 'o-1',
    reminderId: 'r-1',
    scheduledFor: 1_700_000_100_000,
    action: 'done',
    actedAt: 1_700_000_150_000,
    ...overrides,
  };
}

/** Rappel parent minimal (les occurrences référencent les rappels). */
function buildReminder(id: string): Reminder {
  const now = 1_700_000_000_000;
  return {
    id,
    title: `Rappel ${id}`,
    notes: null,
    dueAt: now,
    hasTime: true,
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

describe('repositories/occurrenceRepository', () => {
  let repo: ReturnType<typeof createOccurrenceRepository>;

  beforeEach(() => {
    const db: SQLiteDatabase = createTestDatabase();
    // Les occurrences référencent les rappels : on crée les parents d'abord.
    createReminderRepository(db).create(buildReminder('r-1'));
    createReminderRepository(db).create(buildReminder('r-2'));
    repo = createOccurrenceRepository(db);
  });

  it('insère puis relit une occurrence', () => {
    const occurrence = buildOccurrence();
    repo.create(occurrence);
    expect(repo.listByReminder('r-1')).toEqual([occurrence]);
  });

  it("refuse une occurrence liée à un rappel inexistant (clé étrangère)", () => {
    expect(() => repo.create(buildOccurrence({ reminderId: 'inconnu' }))).toThrow();
  });

  it('liste les occurrences par moment prévu décroissant', () => {
    repo.create(buildOccurrence({ id: 'o-1', scheduledFor: 1000 }));
    repo.create(buildOccurrence({ id: 'o-2', scheduledFor: 3000 }));
    repo.create(buildOccurrence({ id: 'o-3', scheduledFor: 2000 }));
    const ids = repo.listByReminder('r-1').map((occurrence) => occurrence.id);
    expect(ids).toEqual(['o-2', 'o-3', 'o-1']);
  });

  it('filtre par période', () => {
    repo.create(buildOccurrence({ id: 'o-1', scheduledFor: 1000 }));
    repo.create(buildOccurrence({ id: 'o-2', scheduledFor: 5000 }));
    const ids = repo.listBetween(0, 2000).map((occurrence) => occurrence.id);
    expect(ids).toEqual(['o-1']);
  });

  it("n'affiche que les occurrences du rappel demandé", () => {
    repo.create(buildOccurrence({ id: 'o-1', reminderId: 'r-1' }));
    repo.create(buildOccurrence({ id: 'o-2', reminderId: 'r-2' }));
    const ids = repo.listByReminder('r-2').map((occurrence) => occurrence.id);
    expect(ids).toEqual(['o-2']);
  });
});
