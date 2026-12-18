/**
 * Schéma de la base SQLite et migrations versionnées.
 *
 * Principe : la version du schéma est stockée dans `PRAGMA user_version`.
 * `MIGRATIONS[n]` contient les instructions pour passer de la version n-1 à n.
 * Chaque migration est idempotente (CREATE TABLE IF NOT EXISTS, INSERT OR
 * IGNORE) et s'exécute dans une transaction : en cas d'échec, rien n'est écrit.
 */

/** Version actuelle du schéma ; incrémenter en ajoutant une entrée à MIGRATIONS. */
export const SCHEMA_VERSION = 1;

/** Catégories créées automatiquement à la première ouverture. */
export const DEFAULT_CATEGORIES = [
  { id: 'cat-travail', name: 'Travail', color: '#4F80E1', icon: 'briefcase-outline' },
  { id: 'cat-perso', name: 'Perso', color: '#E1913C', icon: 'person-outline' },
  { id: 'cat-sante', name: 'Santé', color: '#3FB27F', icon: 'medkit-outline' },
  { id: 'cat-etudes', name: 'Études', color: '#8E5BD9', icon: 'school-outline' },
  { id: 'cat-autre', name: 'Autre', color: '#8A94A6', icon: 'ellipsis-horizontal-outline' },
] as const;

const CREATE_CATEGORIES = `
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    icon TEXT NOT NULL
  )
`;

const CREATE_REMINDERS = `
  CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    notes TEXT,
    due_at INTEGER,
    has_time INTEGER NOT NULL DEFAULT 1,
    recurrence TEXT NOT NULL DEFAULT 'none'
      CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
    weekday INTEGER,
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high')),
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done', 'archived')),
    notification_ids TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    completed_at INTEGER
  )
`;

const CREATE_OCCURRENCES = `
  CREATE TABLE IF NOT EXISTS occurrences (
    id TEXT PRIMARY KEY NOT NULL,
    reminder_id TEXT NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
    scheduled_for INTEGER NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('done', 'snoozed', 'missed')),
    acted_at INTEGER NOT NULL
  )
`;

const CREATE_SETTINGS = `
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  )
`;

/** Migrations indexées par version cible. */
export const MIGRATIONS: Readonly<Record<number, readonly string[]>> = {
  1: [
    CREATE_CATEGORIES,
    CREATE_REMINDERS,
    'CREATE INDEX IF NOT EXISTS idx_reminders_due_at ON reminders(due_at)',
    'CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status)',
    CREATE_OCCURRENCES,
    'CREATE INDEX IF NOT EXISTS idx_occurrences_reminder ON occurrences(reminder_id)',
    'CREATE INDEX IF NOT EXISTS idx_occurrences_scheduled ON occurrences(scheduled_for)',
    CREATE_SETTINGS,
    ...DEFAULT_CATEGORIES.map(
      (category) =>
        `INSERT OR IGNORE INTO categories (id, name, color, icon) VALUES ('${category.id}', '${category.name}', '${category.color}', '${category.icon}')`,
    ),
  ],
};
