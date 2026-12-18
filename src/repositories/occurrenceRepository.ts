import type { SQLiteBindParams, SQLiteDatabase } from 'expo-sqlite';

import type { Occurrence, OccurrenceAction } from '@/domain/types';

/**
 * Repository de la table `occurrences` : historique des passages passés
 * d'un rappel (terminé, reporté ou manqué).
 */

/** Ligne brute de la table occurrences. */
interface OccurrenceRow {
  id: string;
  reminder_id: string;
  scheduled_for: number;
  action: string;
  acted_at: number;
}

const COLUMNS = 'id, reminder_id, scheduled_for, action, acted_at';

/** Convertit une ligne SQLite en objet du domaine. */
function rowToOccurrence(row: OccurrenceRow): Occurrence {
  return {
    id: row.id,
    reminderId: row.reminder_id,
    scheduledFor: row.scheduled_for,
    action: row.action as OccurrenceAction,
    actedAt: row.acted_at,
  };
}

/** Crée le repository des occurrences sur la base fournie. */
export function createOccurrenceRepository(db: SQLiteDatabase) {
  /** Enregistre une occurrence dans l'historique. */
  function create(occurrence: Occurrence): void {
    db.runSync(
      `INSERT INTO occurrences (${COLUMNS}) VALUES (?, ?, ?, ?, ?)`,
      [
        occurrence.id,
        occurrence.reminderId,
        occurrence.scheduledFor,
        occurrence.action,
        occurrence.actedAt,
      ] satisfies SQLiteBindParams,
    );
  }

  /** Liste toutes les occurrences d'un rappel, de la plus récente à la plus ancienne. */
  function listByReminder(reminderId: string): Occurrence[] {
    const rows = db.getAllSync<OccurrenceRow>(
      `SELECT ${COLUMNS} FROM occurrences WHERE reminder_id = ? ORDER BY scheduled_for DESC`,
      [reminderId],
    );
    return rows.map(rowToOccurrence);
  }

  /** Liste les occurrences dont le moment prévu est compris entre deux bornes (epoch ms). */
  function listBetween(startMs: number, endMs: number): Occurrence[] {
    const rows = db.getAllSync<OccurrenceRow>(
      `SELECT ${COLUMNS} FROM occurrences
       WHERE scheduled_for >= ? AND scheduled_for <= ? ORDER BY scheduled_for DESC`,
      [startMs, endMs],
    );
    return rows.map(rowToOccurrence);
  }

  /**
   * Supprime les occurrences d'un rappel enregistrées à partir de `sinceMs`
   * (utilisé pour annuler une action : l'historique revient à l'état d'avant).
   */
  function removeByReminderSince(reminderId: string, sinceMs: number): void {
    db.runSync('DELETE FROM occurrences WHERE reminder_id = ? AND acted_at >= ?', [
      reminderId,
      sinceMs,
    ]);
  }

  /** Supprime toutes les occurrences (utilisé par l'import de données JSON). */
  function removeAll(): void {
    db.runSync('DELETE FROM occurrences');
  }

  return { create, listByReminder, listBetween, removeByReminderSince, removeAll };
}

/** Type public du repository des occurrences. */
export type OccurrenceRepository = ReturnType<typeof createOccurrenceRepository>;
