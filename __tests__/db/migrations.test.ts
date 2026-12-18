import { openDatabaseSync } from 'expo-sqlite';

import { runMigrations } from '@/db/migrations';
import { DEFAULT_CATEGORIES, SCHEMA_VERSION } from '@/db/schema';
import type { SQLiteDatabase } from 'expo-sqlite';

/** Ouvre une base vierge, sans appliquer les migrations. */
function createFreshDatabase(): SQLiteDatabase {
  const db = openDatabaseSync(':memory:');
  db.execSync('PRAGMA foreign_keys = ON');
  return db;
}

describe('db/migrations', () => {
  it('passe une base vierge à la version courante du schéma', () => {
    const db = createFreshDatabase();
    runMigrations(db);
    const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(SCHEMA_VERSION);
  });

  it('crée les quatre tables attendues', () => {
    const db = createFreshDatabase();
    runMigrations(db);
    const rows = db.getAllSync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    const tableNames = rows.map((row) => row.name);
    expect(tableNames).toEqual(expect.arrayContaining(['reminders', 'occurrences', 'categories', 'settings']));
  });

  it('crée les index sur due_at et status', () => {
    const db = createFreshDatabase();
    runMigrations(db);
    const rows = db.getAllSync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'index'",
    );
    const indexNames = rows.map((row) => row.name);
    expect(indexNames).toEqual(
      expect.arrayContaining(['idx_reminders_due_at', 'idx_reminders_status']),
    );
  });

  it('insère les catégories par défaut', () => {
    const db = createFreshDatabase();
    runMigrations(db);
    // Sans ORDER BY, l'ordre des lignes n'est pas garanti : on compare trié.
    const rows = db.getAllSync<{ id: string }>('SELECT id FROM categories');
    expect(rows.map((row) => row.id).sort()).toEqual(
      DEFAULT_CATEGORIES.map((category) => category.id).sort(),
    );
  });

  it('est idempotent : appliquer les migrations deux fois ne modifie rien', () => {
    const db = createFreshDatabase();
    runMigrations(db);
    expect(() => runMigrations(db)).not.toThrow();
    const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(SCHEMA_VERSION);
    const categories = db.getAllSync<{ id: string }>('SELECT id FROM categories');
    expect(categories).toHaveLength(DEFAULT_CATEGORIES.length);
  });

  it("refuse une base plus récente que l'application", () => {
    const db = createFreshDatabase();
    db.execSync(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
    expect(() => runMigrations(db)).toThrow(/plus récente/);
  });
});
