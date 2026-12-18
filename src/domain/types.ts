/**
 * Types du domaine métier.
 * Ce fichier est du TypeScript pur : aucune dépendance à React ni Expo,
 * il est testable partout et sert de contrat entre les couches.
 */

/** Types de répétition d'un rappel. */
export type ReminderRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

/** Cycle de vie d'un rappel. */
export type ReminderStatus = 'active' | 'done' | 'archived';

/** Priorité d'un rappel. */
export type ReminderPriority = 'normal' | 'high';

/** Action enregistrée sur une occurrence passée d'un rappel. */
export type OccurrenceAction = 'done' | 'snoozed' | 'missed';

/**
 * Un rappel de l'application.
 * Les dates sont des epoch ms (nombre), jamais des objets Date :
 * cela garde le domaine sérialisable et indépendant du fuseau d'affichage.
 */
export interface Reminder {
  id: string;
  title: string;
  notes: string | null;
  /** Échéance en epoch ms ; null si le rappel n'a pas encore de date. */
  dueAt: number | null;
  /** Vrai si l'utilisateur a donné une heure ; sinon l'heure par défaut s'applique. */
  hasTime: boolean;
  recurrence: ReminderRecurrence;
  /**
   * Jour de la semaine pour `recurrence = 'weekly'`.
   * Convention Expo notifications : 1 = dimanche, 2 = lundi, …, 7 = samedi.
   */
  weekday: number | null;
  priority: ReminderPriority;
  categoryId: string | null;
  status: ReminderStatus;
  /** Identifiants des notifications actuellement programmées pour ce rappel. */
  notificationIds: string[];
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

/** Une occurrence passée d'un rappel (historique des répétitions). */
export interface Occurrence {
  id: string;
  reminderId: string;
  /** Moment où l'occurrence était prévue, en epoch ms. */
  scheduledFor: number;
  action: OccurrenceAction;
  /** Moment où l'utilisateur a agi (ou où l'occurrence a été marquée manquée). */
  actedAt: number;
}

/** Catégorie colorée d'un rappel. */
export interface Category {
  id: string;
  name: string;
  color: string;
  /** Nom d'icône Ionicons, interprété par la couche UI. */
  icon: string;
}
