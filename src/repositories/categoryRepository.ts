import type { SQLiteDatabase } from 'expo-sqlite';

import type { Category } from '@/domain/types';

/**
 * Repository de la table `categories`.
 * Les catégories par défaut sont insérées par la migration 1 ; ce repository
 * permet de les lire et, plus tard, d'en gérer de personnalisées.
 */

/** Ligne brute de la table categories. */
interface CategoryRow {
  id: string;
  name: string;
  color: string;
  icon: string;
}

const COLUMNS = 'id, name, color, icon';

/** Convertit une ligne SQLite en objet du domaine. */
function rowToCategory(row: CategoryRow): Category {
  return { id: row.id, name: row.name, color: row.color, icon: row.icon };
}

/** Crée le repository des catégories sur la base fournie. */
export function createCategoryRepository(db: SQLiteDatabase) {
  /** Insère une nouvelle catégorie. */
  function create(category: Category): void {
    db.runSync(`INSERT INTO categories (${COLUMNS}) VALUES (?, ?, ?, ?)`, [
      category.id,
      category.name,
      category.color,
      category.icon,
    ]);
  }

  /** Met à jour le nom, la couleur et l'icône d'une catégorie. */
  function update(category: Category): void {
    db.runSync('UPDATE categories SET name = ?, color = ?, icon = ? WHERE id = ?', [
      category.name,
      category.color,
      category.icon,
      category.id,
    ]);
  }

  /**
   * Supprime une catégorie. Les rappels liés voient leur category_id
   * repasser à null (ON DELETE SET NULL), ils ne sont pas perdus.
   */
  function remove(id: string): void {
    db.runSync('DELETE FROM categories WHERE id = ?', [id]);
  }

  /**
   * Supprime toutes les catégories (utilisé par l'import de données JSON).
   * Les rappels sont réinsérés après les catégories par le service d'import.
   */
  function removeAll(): void {
    db.runSync('DELETE FROM categories');
  }

  /** Renvoie une catégorie par son identifiant, ou null si elle n'existe pas. */
  function getById(id: string): Category | null {
    const row = db.getFirstSync<CategoryRow>(`SELECT ${COLUMNS} FROM categories WHERE id = ?`, [id]);
    return row ? rowToCategory(row) : null;
  }

  /** Liste toutes les catégories, triées par nom. */
  function list(): Category[] {
    const rows = db.getAllSync<CategoryRow>(`SELECT ${COLUMNS} FROM categories ORDER BY name ASC`);
    return rows.map(rowToCategory);
  }

  return { create, update, remove, removeAll, getById, list };
}

/** Type public du repository des catégories. */
export type CategoryRepository = ReturnType<typeof createCategoryRepository>;
