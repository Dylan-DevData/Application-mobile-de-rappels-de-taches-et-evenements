import type { SQLiteBindParams, SQLiteDatabase } from 'expo-sqlite';

import type { Reminder, ReminderStatus } from '@/domain/types';

/**
 * Repository de la table `reminders`.
 * Seule couche autorisée à écrire du SQL pour cette table : elle traduit les
 * lignes SQLite (snake_case) en objets du domaine (camelCase).
 */

/** Ligne brute de la table reminders. */
interface ReminderRow {
  id: string;
  title: string;
  notes: string | null;
  due_at: number | null;
  has_time: number;
  recurrence: string;
  weekday: number | null;
  priority: string;
  category_id: string | null;
  status: string;
  notification_ids: string;
  created_at: number;
  updated_at: number;
  completed_at: number | null;
}

/** Critères de filtrage pour lister les rappels. */
export interface ReminderFilters {
  status?: ReminderStatus;
  categoryId?: string;
  /** Recherche insensible à la casse dans le titre et les notes. */
  query?: string;
}

/** Colonnes de la table, dans l'ordre des paramètres d'insertion. */
const COLUMNS =
  'id, title, notes, due_at, has_time, recurrence, weekday, priority, category_id, status, notification_ids, created_at, updated_at, completed_at';

const INSERT_SQL = `INSERT INTO reminders (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const UPDATE_SQL = `UPDATE reminders SET
  title = ?, notes = ?, due_at = ?, has_time = ?, recurrence = ?, weekday = ?,
  priority = ?, category_id = ?, status = ?, notification_ids = ?,
  updated_at = ?, completed_at = ?
  WHERE id = ?`;

/**
 * Convertit la valeur JSON de `notification_ids` en tableau de chaînes.
 * Tolère un contenu corrompu : mieux vaut perdre la liste des notifications
 * (la réconciliation la reconstruira) que faire planter l'application.
 */
function parseNotificationIds(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (Array.isArray(parsed) && parsed.every((value): value is string => typeof value === 'string')) {
      return parsed;
    }
    return [];
  } catch {
    return [];
  }
}

/** Convertit une ligne SQLite en objet du domaine. */
function rowToReminder(row: ReminderRow): Reminder {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    dueAt: row.due_at,
    hasTime: row.has_time === 1,
    recurrence: row.recurrence as Reminder['recurrence'],
    weekday: row.weekday,
    priority: row.priority as Reminder['priority'],
    categoryId: row.category_id,
    status: row.status as ReminderStatus,
    notificationIds: parseNotificationIds(row.notification_ids),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

/** Convertit un rappel du domaine en paramètres SQL pour INSERT. */
function reminderToInsertParams(reminder: Reminder): SQLiteBindParams {
  return [
    reminder.id,
    reminder.title,
    reminder.notes,
    reminder.dueAt,
    reminder.hasTime ? 1 : 0,
    reminder.recurrence,
    reminder.weekday,
    reminder.priority,
    reminder.categoryId,
    reminder.status,
    JSON.stringify(reminder.notificationIds),
    reminder.createdAt,
    reminder.updatedAt,
    reminder.completedAt,
  ];
}

/** Convertit un rappel du domaine en paramètres SQL pour UPDATE. */
function reminderToUpdateParams(reminder: Reminder): SQLiteBindParams {
  return [
    reminder.title,
    reminder.notes,
    reminder.dueAt,
    reminder.hasTime ? 1 : 0,
    reminder.recurrence,
    reminder.weekday,
    reminder.priority,
    reminder.categoryId,
    reminder.status,
    JSON.stringify(reminder.notificationIds),
    reminder.updatedAt,
    reminder.completedAt,
    reminder.id,
  ];
}

/** Échappe les caractères spéciaux de LIKE pour une recherche littérale. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

/** Crée le repository des rappels sur la base fournie. */
export function createReminderRepository(db: SQLiteDatabase) {
  /** Insère un nouveau rappel. */
  function create(reminder: Reminder): void {
    db.runSync(INSERT_SQL, reminderToInsertParams(reminder));
  }

  /** Met à jour toutes les colonnes modifiables d'un rappel existant. */
  function update(reminder: Reminder): void {
    db.runSync(UPDATE_SQL, reminderToUpdateParams(reminder));
  }

  /** Supprime un rappel (les occurrences liées sont supprimées en cascade). */
  function remove(id: string): void {
    db.runSync('DELETE FROM reminders WHERE id = ?', [id]);
  }

  /** Supprime tous les rappels (utilisé par l'import de données JSON). */
  function removeAll(): void {
    db.runSync('DELETE FROM reminders');
  }

  /** Renvoie un rappel par son identifiant, ou null s'il n'existe pas. */
  function getById(id: string): Reminder | null {
    const row = db.getFirstSync<ReminderRow>(`SELECT ${COLUMNS} FROM reminders WHERE id = ?`, [id]);
    return row ? rowToReminder(row) : null;
  }

  /** Liste les rappels selon les filtres, triés par échéance (sans date en dernier). */
  function list(filters: ReminderFilters = {}): Reminder[] {
    const conditions: string[] = [];
    const params: SQLiteBindParams = [];

    if (filters.status) {
      conditions.push('status = ?');
      params.push(filters.status);
    }
    if (filters.categoryId) {
      conditions.push('category_id = ?');
      params.push(filters.categoryId);
    }
    if (filters.query) {
      const like = `%${escapeLike(filters.query)}%`;
      conditions.push("(title LIKE ? ESCAPE '\\' OR notes LIKE ? ESCAPE '\\')");
      params.push(like, like);
    }

    const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.getAllSync<ReminderRow>(
      `SELECT ${COLUMNS} FROM reminders${where} ORDER BY due_at IS NULL, due_at ASC, created_at ASC`,
      params,
    );
    return rows.map(rowToReminder);
  }

  /** Liste les rappels actifs dont l'échéance est comprise entre deux bornes (epoch ms). */
  function listDueBetween(startMs: number, endMs: number): Reminder[] {
    const rows = db.getAllSync<ReminderRow>(
      `SELECT ${COLUMNS} FROM reminders
       WHERE status = 'active' AND due_at IS NOT NULL AND due_at >= ? AND due_at <= ?
       ORDER BY due_at ASC`,
      [startMs, endMs],
    );
    return rows.map(rowToReminder);
  }

  /**
   * Change le statut d'un rappel. Passer à 'done' horodate `completed_at`,
   * tout autre statut le remet à null (un rappel reporté n'est pas terminé).
   */
  function setStatus(id: string, status: ReminderStatus, now: number): void {
    const completedAt = status === 'done' ? now : null;
    db.runSync('UPDATE reminders SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?', [
      status,
      completedAt,
      now,
      id,
    ]);
  }

  /** Remplace la liste des identifiants de notifications programmées. */
  function setNotificationIds(id: string, notificationIds: string[], now: number): void {
    db.runSync('UPDATE reminders SET notification_ids = ?, updated_at = ? WHERE id = ?', [
      JSON.stringify(notificationIds),
      now,
      id,
    ]);
  }

  return {
    create,
    update,
    remove,
    removeAll,
    getById,
    list,
    listDueBetween,
    setStatus,
    setNotificationIds,
  };
}

/** Type public du repository des rappels. */
export type ReminderRepository = ReturnType<typeof createReminderRepository>;
