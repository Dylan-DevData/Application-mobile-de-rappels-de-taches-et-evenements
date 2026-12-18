import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Repository de la table `settings` (clé / valeur) : profil, voix, thème,
 * heures par défaut. Les valeurs sont stockées en TEXT ; les couches
 * supérieures se chargent de les convertir (booléens, nombres, JSON).
 */

/** Ligne brute de la table settings. */
interface SettingRow {
  key: string;
  value: string;
}

/** Crée le repository des réglages sur la base fournie. */
export function createSettingsRepository(db: SQLiteDatabase) {
  /** Renvoie la valeur d'un réglage, ou null s'il n'est pas défini. */
  function get(key: string): string | null {
    const row = db.getFirstSync<SettingRow>('SELECT value FROM settings WHERE key = ?', [key]);
    return row ? row.value : null;
  }

  /** Renvoie tous les réglages sous forme d'objet clé / valeur. */
  function getAll(): Record<string, string> {
    const rows = db.getAllSync<SettingRow>('SELECT key, value FROM settings');
    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    return settings;
  }

  /** Définit (ou remplace) la valeur d'un réglage. */
  function set(key: string, value: string): void {
    db.runSync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  }

  /** Définit plusieurs réglages en une seule transaction. */
  function setMany(values: Record<string, string>): void {
    db.withTransactionSync(() => {
      for (const [key, value] of Object.entries(values)) {
        set(key, value);
      }
    });
  }

  /** Supprime un réglage. */
  function remove(key: string): void {
    db.runSync('DELETE FROM settings WHERE key = ?', [key]);
  }

  return { get, getAll, set, setMany, remove };
}

/** Type public du repository des réglages. */
export type SettingsRepository = ReturnType<typeof createSettingsRepository>;
