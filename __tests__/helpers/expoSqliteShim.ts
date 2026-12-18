import BetterSqlite3 from 'better-sqlite3';
import type { Database as BetterDatabase } from 'better-sqlite3';

/**
 * Shim d'expo-sqlite pour les tests Jest, construit sur better-sqlite3.
 *
 * L'application importe `expo-sqlite` ; en tests, le moduleNameMapper de
 * jest.config.js redirige ce module vers ce fichier. Les repositories sont
 * ainsi testés avec du vrai SQL, sur une base réelle en mémoire (`:memory:`),
 * sans émulateur ni module natif Expo.
 *
 * Seules les méthodes utilisées par l'application sont implémentées
 * (API synchrone d'expo-sqlite).
 */

/** Paramètres acceptés pour les requêtes paramétrées. */
export type SQLiteBindParams = (string | number | boolean | null)[];

/** Résultat d'une écriture, aligné sur expo-sqlite. */
export interface SQLiteRunResult {
  changes: number;
  lastInsertRowid: number;
}

/** Enveloppe d'une base better-sqlite3, compatible avec l'API expo-sqlite synchrone. */
export class SQLiteDatabaseShim {
  private readonly db: BetterDatabase;

  constructor(db: BetterDatabase) {
    this.db = db;
  }

  /** Exécute du SQL brut, éventuellement plusieurs instructions. */
  execSync(source: string): void {
    this.db.exec(source);
  }

  /** Exécute une écriture paramétrée et renvoie le nombre de lignes modifiées. */
  runSync(source: string, params: SQLiteBindParams = []): SQLiteRunResult {
    const result = this.db.prepare(source).run(...params);
    return { changes: result.changes, lastInsertRowid: Number(result.lastInsertRowid) };
  }

  /** Renvoie toutes les lignes d'une lecture paramétrée, sous forme d'objets. */
  getAllSync<T>(source: string, params: SQLiteBindParams = []): T[] {
    return this.db.prepare(source).all(...params) as T[];
  }

  /** Renvoie la première ligne d'une lecture, ou null si vide. */
  getFirstSync<T>(source: string, params: SQLiteBindParams = []): T | null {
    const row = this.db.prepare(source).get(...params) as T | undefined;
    return row ?? null;
  }

  /** Exécute une fonction dans une transaction (rollback si elle lève). */
  withTransactionSync<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }
}

/** Type exposé à la place de SQLiteDatabase d'expo-sqlite. */
export type SQLiteDatabase = SQLiteDatabaseShim;

/** Ouvre une base (en mémoire si le nom est `:memory:`). */
export function openDatabaseSync(name: string): SQLiteDatabaseShim {
  const db = new BetterSqlite3(name);
  return new SQLiteDatabaseShim(db);
}
