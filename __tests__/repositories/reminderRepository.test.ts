import { createReminderRepository } from '@/repositories/reminderRepository';
import type { Reminder } from '@/domain/types';
import { createTestDatabase } from '../helpers/testDb';

/** Rappel d'exemple, entièrement renseigné, réutilisable par les tests. */
function buildReminder(overrides: Partial<Reminder> = {}): Reminder {
  const now = 1_700_000_000_000;
  return {
    id: 'r-1',
    title: 'Appeler le fournisseur',
    notes: null,
    dueAt: 1_700_000_100_000,
    hasTime: true,
    recurrence: 'none',
    weekday: null,
    priority: 'normal',
    categoryId: 'cat-travail',
    status: 'active',
    notificationIds: ['notif-1'],
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    ...overrides,
  };
}

describe('repositories/reminderRepository', () => {
  let repo: ReturnType<typeof createReminderRepository>;

  beforeEach(() => {
    repo = createReminderRepository(createTestDatabase());
  });

  describe('create / getById', () => {
    it('insère puis relit un rappel avec toutes ses colonnes', () => {
      const reminder = buildReminder();
      repo.create(reminder);
      expect(repo.getById(reminder.id)).toEqual(reminder);
    });

    it('renvoie null pour un identifiant inconnu', () => {
      expect(repo.getById('inconnu')).toBeNull();
    });

    it('relit correctement un rappel sans heure ni catégorie', () => {
      const reminder = buildReminder({
        dueAt: null,
        hasTime: false,
        categoryId: null,
        notificationIds: [],
      });
      repo.create(reminder);
      expect(repo.getById(reminder.id)).toEqual(reminder);
    });

    it("tolère un JSON de notification_ids corrompu en renvoyant un tableau vide", () => {
      const db = createTestDatabase();
      const localRepo = createReminderRepository(db);
      localRepo.create(buildReminder());
      db.runSync("UPDATE reminders SET notification_ids = '{pas du json}' WHERE id = 'r-1'");
      expect(localRepo.getById('r-1')?.notificationIds).toEqual([]);
    });
  });

  describe('update', () => {
    it('met à jour les champs et conserve les autres', () => {
      const reminder = buildReminder();
      repo.create(reminder);
      const updated: Reminder = {
        ...reminder,
        title: 'Appeler le nouveau fournisseur',
        priority: 'high',
        dueAt: 1_700_000_200_000,
        updatedAt: reminder.updatedAt + 1000,
      };
      repo.update(updated);
      expect(repo.getById(reminder.id)).toEqual(updated);
    });
  });

  describe('remove', () => {
    it('supprime le rappel', () => {
      repo.create(buildReminder());
      repo.remove('r-1');
      expect(repo.getById('r-1')).toBeNull();
    });

    it('supprime en cascade les occurrences liées', () => {
      const db = createTestDatabase();
      const localRepo = createReminderRepository(db);
      localRepo.create(buildReminder());
      db.runSync(
        "INSERT INTO occurrences (id, reminder_id, scheduled_for, action, acted_at) VALUES ('o-1', 'r-1', 1000, 'done', 2000)",
      );
      localRepo.remove('r-1');
      const rows = db.getAllSync<{ id: string }>('SELECT id FROM occurrences');
      expect(rows).toHaveLength(0);
    });
  });

  describe('list', () => {
    const base = 1_700_000_000_000;

    beforeEach(() => {
      repo.create(buildReminder({ id: 'r-1', title: 'Appeler le fournisseur', dueAt: base + 3000 }));
      repo.create(
        buildReminder({ id: 'r-2', title: 'Courses', categoryId: 'cat-perso', dueAt: base + 1000 }),
      );
      repo.create(buildReminder({ id: 'r-3', title: 'Sport', status: 'done', dueAt: base + 2000 }));
      repo.create(buildReminder({ id: 'r-4', title: 'Sans date', dueAt: null, hasTime: false }));
    });

    it('liste tout par échéance croissante, sans date en dernier', () => {
      const ids = repo.list().map((reminder) => reminder.id);
      expect(ids).toEqual(['r-2', 'r-3', 'r-1', 'r-4']);
    });

    it('filtre par statut', () => {
      const ids = repo.list({ status: 'done' }).map((reminder) => reminder.id);
      expect(ids).toEqual(['r-3']);
    });

    it('filtre par catégorie', () => {
      const ids = repo.list({ categoryId: 'cat-perso' }).map((reminder) => reminder.id);
      expect(ids).toEqual(['r-2']);
    });

    it('recherche dans le titre, insensible aux caractères spéciaux de LIKE', () => {
      repo.create(buildReminder({ id: 'r-5', title: 'Appeler 100% du temps' }));
      const ids = repo.list({ query: '100%' }).map((reminder) => reminder.id);
      expect(ids).toEqual(['r-5']);
    });

    it('recherche aussi dans les notes', () => {
      repo.create(
        buildReminder({ id: 'r-6', title: 'Dentiste', notes: 'rue de la Paix', categoryId: null }),
      );
      const ids = repo.list({ query: 'paix' }).map((reminder) => reminder.id);
      expect(ids).toEqual(['r-6']);
    });

    it('combine plusieurs filtres', () => {
      const ids = repo
        .list({ status: 'active', categoryId: 'cat-travail', query: 'fournisseur' })
        .map((reminder) => reminder.id);
      expect(ids).toEqual(['r-1']);
    });
  });

  describe('listDueBetween', () => {
    it('renvoie uniquement les rappels actifs dont la date est dans la plage', () => {
      const base = 1_700_000_000_000;
      repo.create(buildReminder({ id: 'r-1', dueAt: base + 1000 }));
      repo.create(buildReminder({ id: 'r-2', dueAt: base + 5000 }));
      repo.create(buildReminder({ id: 'r-3', dueAt: base + 9000 }));
      repo.create(buildReminder({ id: 'r-4', dueAt: base + 5000, status: 'done' }));
      repo.create(buildReminder({ id: 'r-5', dueAt: null }));

      const ids = repo
        .listDueBetween(base, base + 6000)
        .map((reminder) => reminder.id);
      expect(ids).toEqual(['r-1', 'r-2']);
    });
  });

  describe('setStatus', () => {
    it('horodate completed_at quand on passe à done', () => {
      repo.create(buildReminder());
      repo.setStatus('r-1', 'done', 1_700_000_500_000);
      const reminder = repo.getById('r-1');
      expect(reminder?.status).toBe('done');
      expect(reminder?.completedAt).toBe(1_700_000_500_000);
    });

    it('remet completed_at à null quand on repasse à active (report)', () => {
      repo.create(buildReminder());
      repo.setStatus('r-1', 'done', 1000);
      repo.setStatus('r-1', 'active', 2000);
      const reminder = repo.getById('r-1');
      expect(reminder?.status).toBe('active');
      expect(reminder?.completedAt).toBeNull();
    });
  });

  describe('setNotificationIds', () => {
    it('remplace la liste des notifications', () => {
      repo.create(buildReminder());
      repo.setNotificationIds('r-1', ['notif-A', 'notif-B'], 1_700_000_600_000);
      const reminder = repo.getById('r-1');
      expect(reminder?.notificationIds).toEqual(['notif-A', 'notif-B']);
      expect(reminder?.updatedAt).toBe(1_700_000_600_000);
    });
  });

  describe('intégrité référentielle', () => {
    it("refuse un rappel avec une catégorie inconnue (clé étrangère active)", () => {
      expect(() => repo.create(buildReminder({ categoryId: 'cat-inconnue' }))).toThrow();
    });

    it("remet category_id à null quand la catégorie est supprimée", () => {
      const db = createTestDatabase();
      const localRepo = createReminderRepository(db);
      localRepo.create(buildReminder({ categoryId: 'cat-travail' }));
      db.runSync("DELETE FROM categories WHERE id = 'cat-travail'");
      expect(localRepo.getById('r-1')?.categoryId).toBeNull();
    });
  });
});
