import type { SQLiteDatabase } from 'expo-sqlite';

import { DEFAULT_CATEGORIES } from '@/db/schema';
import type { Category, Reminder } from '@/domain/types';
import { createCategoryRepository } from '@/repositories/categoryRepository';
import { createReminderRepository } from '@/repositories/reminderRepository';
import { createTestDatabase } from '../helpers/testDb';

/** Rappel minimal lié à la catégorie Travail, pour tester la suppression. */
function buildReminder(): Reminder {
  const now = 1_700_000_000_000;
  return {
    id: 'r-1',
    title: 'Appeler le fournisseur',
    notes: null,
    dueAt: now,
    hasTime: true,
    recurrence: 'none',
    weekday: null,
    priority: 'normal',
    categoryId: 'cat-travail',
    status: 'active',
    notificationIds: [],
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

describe('repositories/categoryRepository', () => {
  let db: SQLiteDatabase;
  let repo: ReturnType<typeof createCategoryRepository>;

  beforeEach(() => {
    db = createTestDatabase();
    repo = createCategoryRepository(db);
  });

  it('liste les catégories par défaut créées par la migration', () => {
    const categories = repo.list();
    expect(categories).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(categories.map((category) => category.id)).toEqual(
      expect.arrayContaining(DEFAULT_CATEGORIES.map((category) => category.id)),
    );
  });

  it('crée, lit et met à jour une catégorie', () => {
    const category: Category = {
      id: 'cat-maison',
      name: 'Maison',
      color: '#123456',
      icon: 'home-outline',
    };
    repo.create(category);
    expect(repo.getById('cat-maison')).toEqual(category);

    repo.update({ ...category, name: 'Maison & jardin', color: '#654321' });
    expect(repo.getById('cat-maison')?.name).toBe('Maison & jardin');
    expect(repo.getById('cat-maison')?.color).toBe('#654321');
  });

  it('renvoie null pour une catégorie inconnue', () => {
    expect(repo.getById('inconnu')).toBeNull();
  });

  it('supprime une catégorie sans perdre les rappels liés', () => {
    const reminders = createReminderRepository(db);
    reminders.create(buildReminder());
    repo.remove('cat-travail');
    expect(repo.getById('cat-travail')).toBeNull();
    expect(reminders.getById('r-1')?.categoryId).toBeNull();
  });
});
