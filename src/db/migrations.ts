import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATIONS, SCHEMA_VERSION } from './schema';

/**
 * Applique les migrations jusqu'à la version courante du schéma.
 * Lit `PRAGMA user_version`, exécute chaque migration dans une transaction,
 * puis met à jour la version. Rappeler la fonction est sans effet si la base
 * est déjà à jour (idempotent).
 * Lève une erreur si la base provient d'une version d'application plus récente.
 */
export function runMigrations(db: SQLiteDatabase): void {
  const versionRow = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let version = versionRow?.user_version ?? 0;

  if (version > SCHEMA_VERSION) {
    throw new Error(
      `La base de données (version ${version}) est plus récente que l'application (version ${SCHEMA_VERSION}). Mettez l'application à jour.`,
    );
  }

  while (version < SCHEMA_VERSION) {
    const target = version + 1;
    const statements = MIGRATIONS[target];
    if (!statements) {
      throw new Error(`Aucune migration définie pour la version ${target}.`);
    }
    db.withTransactionSync(() => {
      for (const statement of statements) {
        db.execSync(statement);
      }
    });
    db.execSync(`PRAGMA user_version = ${target}`);
    version = target;
  }
}
