import { createTestDatabase } from '../helpers/testDb';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  applyImportPayload,
  buildExportPayload,
  InvalidImportError,
  parseImportPayload,
} from '@/services/exportService';
import { createReminderRepository } from '@/repositories/reminderRepository';
import { createOccurrenceRepository } from '@/repositories/occurrenceRepository';
import { createCategoryRepository } from '@/repositories/categoryRepository';
import { createSettingsRepository } from '@/repositories/settingsRepository';
import type { Reminder } from '@/domain/types';
import { createDailyDataService } from '@/services/dailyDataService';
import { cancelAllFollowUps, hasDailyNotifications, scheduleFocus, syncRoutineNotifications } from '@/services/dailyNotificationService';

/**
 * Tests du service d'export / import JSON : construction de la sauvegarde,
 * nettoyage des identifiants de notifications propres à l'appareil,
 * validation stricte du fichier importé, remplacement complet des données
 * et réconciliation des notifications après import.
 */

/** Service simulé : on vérifie seulement que la réconciliation est appelée. */
const mockReconcile = jest.fn(async () => ({ cancelled: 0, rescheduled: 0 }));

jest.mock('@/services/reminderService', () => ({
  getReminderService: jest.fn(async () => ({
    reconcileNotifications: mockReconcile,
  })),
}));
jest.mock('@/services/dailyNotificationService', () => ({
  cancelAllFollowUps: jest.fn(async () => undefined), hasDailyNotifications: jest.fn(async () => false),
  cancelFocus: jest.fn(), scheduleFocus: jest.fn(), syncRoutineNotifications: jest.fn(),
}));

/** Fabrique un rappel de test. */
function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'r1',
    title: 'Appeler le fournisseur',
    notes: null,
    dueAt: new Date(2024, 0, 15, 8, 0).getTime(),
    hasTime: true,
    recurrence: 'none',
    weekday: null,
    priority: 'normal',
    categoryId: null,
    status: 'active',
    notificationIds: ['notif-1'],
    createdAt: 1,
    updatedAt: 1,
    completedAt: null,
    ...overrides,
  };
}

/** Remplit une base avec un jeu de données représentatif. */
function seed(db: SQLiteDatabase): void {
  // On part d'une base vide : la migration 1 insère des catégories par
  // défaut qu'il faut retirer pour contrôler exactement le contenu.
  db.runSync('DELETE FROM occurrences');
  db.runSync('DELETE FROM reminders');
  db.runSync('DELETE FROM categories');
  const categories = createCategoryRepository(db);
  const reminders = createReminderRepository(db);
  const occurrences = createOccurrenceRepository(db);
  const settings = createSettingsRepository(db);

  categories.create({ id: 'cat-perso', name: 'Perso', color: '#E1913C', icon: 'person' });
  reminders.create(makeReminder({ categoryId: 'cat-perso' }));
  occurrences.create({
    id: 'o1',
    reminderId: 'r1',
    scheduledFor: 1000,
    action: 'done',
    actedAt: 2000,
  });
  settings.set('theme', 'dark');
}

describe('buildExportPayload', () => {
  it('exporte rappels, occurrences, catégories et réglages', () => {
    const db = createTestDatabase();
    seed(db);

    const payload = buildExportPayload(db, 12345);

    expect(payload.version).toBe(1);
    expect(payload.exportedAt).toBe(12345);
    expect(payload.reminders).toHaveLength(1);
    expect(payload.occurrences).toHaveLength(1);
    expect(payload.categories).toHaveLength(1);
    expect(payload.settings['theme']).toBe('dark');
  });

  it('retire les identifiants de notifications de l\u2019export', () => {
    const db = createTestDatabase();
    seed(db);

    const payload = buildExportPayload(db, 0);

    // Les identifiants sont propres à l'appareil : jamais exportés.
    expect(payload.reminders[0]?.notificationIds).toEqual([]);
  });
});

describe('parseImportPayload', () => {
  it('accepte un export valide et reconstruit la sauvegarde', () => {
    const db = createTestDatabase();
    seed(db);
    const payload = buildExportPayload(db, 0);

    const parsed = parseImportPayload(JSON.stringify(payload));

    expect(parsed.reminders).toHaveLength(1);
    expect(parsed.reminders[0]?.title).toBe('Appeler le fournisseur');
    expect(parsed.categories[0]?.name).toBe('Perso');
  });

  it('refuse un JSON invalide', () => {
    expect(() => parseImportPayload('pas du json')).toThrow(InvalidImportError);
  });

  it('refuse une version inconnue', () => {
    const text = JSON.stringify({ version: 42, reminders: [] });
    expect(() => parseImportPayload(text)).toThrow(InvalidImportError);
  });

  it('refuse une sauvegarde sans rappels', () => {
    const text = JSON.stringify({ version: 1 });
    expect(() => parseImportPayload(text)).toThrow(InvalidImportError);
  });

  it('refuse un rappel incomplet', () => {
    const text = JSON.stringify({
      version: 1,
      reminders: [{ id: 'r1' }],
    });
    expect(() => parseImportPayload(text)).toThrow(InvalidImportError);
  });

  it('refuse des données quotidiennes corrompues avant de modifier la base', () => {
    expect(() => parseImportPayload(JSON.stringify({ version: 1, reminders: [], settings: { assistant_daily_v1: '{invalid' } }))).toThrow(InvalidImportError);
  });
});

describe('applyImportPayload', () => {
  beforeEach(() => {
    mockReconcile.mockClear();
  });

  it('remplace toutes les données par la sauvegarde', async () => {
    const source = createTestDatabase();
    seed(source);
    const payload = buildExportPayload(source, 0);

    const target = createTestDatabase();
    // Données parasites : elles doivent disparaître après l'import.
    createReminderRepository(target).create(makeReminder({ id: 'ancien', title: 'Vieux' }));

    const report = await applyImportPayload(target, payload);

    expect(report).toEqual({ reminders: 1, occurrences: 1, categories: 1 });
    const reminders = createReminderRepository(target).list();
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.id).toBe('r1');
    expect(reminders[0]?.notificationIds).toEqual([]);
    expect(createOccurrenceRepository(target).listBetween(0, Number.MAX_SAFE_INTEGER)).toHaveLength(1);
    expect(createCategoryRepository(target).list()).toHaveLength(1);
    expect(createSettingsRepository(target).get('theme')).toBe('dark');
  });

  it('réconcilie les notifications après l\u2019import', async () => {
    const source = createTestDatabase();
    seed(source);
    const payload = buildExportPayload(source, 0);

    const target = createTestDatabase();
    await applyImportPayload(target, payload);

    expect(mockReconcile).toHaveBeenCalledTimes(1);
  });

  it('gère une sauvegarde sans catégories ni réglages', async () => {
    const payload: unknown = {
      version: 1,
      exportedAt: 0,
      reminders: [],
      occurrences: [],
      categories: [],
      settings: {},
    };
    const target = createTestDatabase();

    const report = await applyImportPayload(target, parseImportPayload(JSON.stringify(payload)));

    expect(report).toEqual({ reminders: 0, occurrences: 0, categories: 0 });
    expect(mockReconcile).toHaveBeenCalledTimes(1);
  });

  it('nettoie les anciennes relances et restaure les horaires choisis', async () => {
    const source = createTestDatabase();
    const daily = createDailyDataService(source);
    const initial = daily.read();
    daily.setRoutines({ ...initial.routines, morningEnabled: true, morningHour: 7 });
    daily.setFocus({ endAt: 100_000, label: 'focus' });
    const payload = buildExportPayload(source, 0);
    (hasDailyNotifications as jest.Mock).mockResolvedValueOnce(true);
    await applyImportPayload(createTestDatabase(), payload, { now: () => 1 });
    expect(cancelAllFollowUps).toHaveBeenCalled();
    expect(syncRoutineNotifications).toHaveBeenCalledWith(expect.objectContaining({ morningEnabled: true, morningHour: 7 }));
    expect(scheduleFocus).toHaveBeenCalledWith(100_000, 'focus');
  });
});
