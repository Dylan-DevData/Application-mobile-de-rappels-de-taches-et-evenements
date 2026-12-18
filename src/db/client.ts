import * as SQLite from 'expo-sqlite';

import { runMigrations } from './migrations';

/** Nom du fichier de base SQLite de l'application. */
const DATABASE_NAME = 'rappels.db';

/** Instance unique de la base, ouverte paresseusement. */
let database: SQLite.SQLiteDatabase | null = null;

/**
 * Renvoie la base de données de l'application, en l'ouvrant et en migrant au
 * premier appel. Les repositories et services reçoivent la base par injection,
 * ce qui permet de les tester sur une base en mémoire.
 */
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!database) {
    database = SQLite.openDatabaseSync(DATABASE_NAME);
    // Les clés étrangères (suppression en cascade des occurrences) sont
    // désactivées par défaut dans SQLite : il faut les activer par connexion.
    database.execSync('PRAGMA foreign_keys = ON');
    runMigrations(database);
  }
  return database;
}
