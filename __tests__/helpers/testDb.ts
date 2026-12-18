import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { runMigrations } from '@/db/migrations';

/**
 * Crée une base SQLite réelle en mémoire, avec clés étrangères actives et
 * migrations appliquées. Chaque appel renvoie une base vierge : les tests
 * sont totalement indépendants.
 */
export function createTestDatabase(): SQLiteDatabase {
  const db = openDatabaseSync(':memory:');
  db.execSync('PRAGMA foreign_keys = ON');
  runMigrations(db);
  return db;
}
