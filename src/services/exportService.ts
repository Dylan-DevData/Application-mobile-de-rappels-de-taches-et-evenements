import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Category, Occurrence, Reminder } from '@/domain/types';
import { getDatabase } from '@/db/client';
import { createOccurrenceRepository } from '@/repositories/occurrenceRepository';
import { createReminderRepository } from '@/repositories/reminderRepository';
import { createCategoryRepository } from '@/repositories/categoryRepository';
import { createSettingsRepository } from '@/repositories/settingsRepository';
import { getReminderService } from './reminderService';
import { createDailyDataService, parseDailyData } from './dailyDataService';
import { cancelAllFollowUps, cancelFocus, hasDailyNotifications, scheduleFocus, syncRoutineNotifications } from './dailyNotificationService';

/**
 * Service d'export et d'import des données en JSON.
 * Le fichier contient les rappels, occurrences, catégories et réglages :
 * tout ce qui permet de retrouver son compte sur un nouveau téléphone.
 * Le cœur (construction et application d'une sauvegarde) est synchrone et
 * testable sur une base en mémoire ; seules les couches fichier sont Expo.
 */

/** Version du format de sauvegarde : incrémenter en cas de changement. */
export const EXPORT_VERSION = 1;

/** Contenu complet d'une sauvegarde JSON. */
export interface ExportPayload {
  version: number;
  /** Date de l'export, en epoch ms. */
  exportedAt: number;
  reminders: Reminder[];
  occurrences: Occurrence[];
  categories: Category[];
  settings: Record<string, string>;
}

/** Bilan d'un import réussi. */
export interface ImportReport {
  reminders: number;
  occurrences: number;
  categories: number;
}

/** Erreur métier levée quand un fichier d'import est illisible ou invalide. */
export class InvalidImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidImportError';
  }
}

/**
 * Construit le contenu JSON de la sauvegarde depuis une base.
 * Les identifiants de notifications ne sont PAS exportés : ils sont propres
 * à l'appareil et seront reprogrammés par la réconciliation après import.
 */
export function buildExportPayload(db: SQLiteDatabase, exportedAt: number): ExportPayload {
  const reminders = createReminderRepository(db);
  const occurrences = createOccurrenceRepository(db);
  const categories = createCategoryRepository(db);
  const settings = createSettingsRepository(db);

  const reminderList = reminders.list().map((reminder) => ({
    ...reminder,
    // Identifiants propres à l'appareil d'origine : jamais exportés.
    notificationIds: [],
  }));

  return {
    version: EXPORT_VERSION,
    exportedAt,
    reminders: reminderList,
    occurrences: occurrences.listBetween(0, Number.MAX_SAFE_INTEGER),
    categories: categories.list(),
    settings: settings.getAll(),
  };
}

/** Vérifie qu'un objet inconnu est un rappel complet, et le reconstruit. */
function parseReminder(value: unknown): Reminder {
  if (typeof value !== 'object' || value === null) {
    throw new InvalidImportError('rappel invalide');
  }
  const raw = value as Record<string, unknown>;
  const required: (keyof Record<string, unknown>)[] = [
    'id',
    'title',
    'recurrence',
    'priority',
    'status',
    'createdAt',
    'updatedAt',
  ];
  for (const key of required) {
    if (raw[key] === undefined) {
      throw new InvalidImportError(`champ manquant dans un rappel : ${String(key)}`);
    }
  }
  if (typeof raw.id !== 'string' || typeof raw.title !== 'string') {
    throw new InvalidImportError('rappel invalide');
  }
  return {
    id: raw.id,
    title: raw.title,
    notes: typeof raw.notes === 'string' ? raw.notes : null,
    dueAt: typeof raw.dueAt === 'number' ? raw.dueAt : null,
    hasTime: raw.hasTime === true,
    recurrence: (raw.recurrence as Reminder['recurrence']) ?? 'none',
    weekday: typeof raw.weekday === 'number' ? raw.weekday : null,
    priority: (raw.priority as Reminder['priority']) ?? 'normal',
    categoryId: typeof raw.categoryId === 'string' ? raw.categoryId : null,
    status: (raw.status as Reminder['status']) ?? 'active',
    // Toujours vide : les notifications seront reprogrammées localement.
    notificationIds: [],
    createdAt: Number(raw.createdAt),
    updatedAt: Number(raw.updatedAt),
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : null,
  };
}

/** Vérifie et reconstruit une occurrence. */
function parseOccurrence(value: unknown): Occurrence {
  if (typeof value !== 'object' || value === null) {
    throw new InvalidImportError('occurrence invalide');
  }
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.reminderId !== 'string' ||
    typeof raw.scheduledFor !== 'number' ||
    typeof raw.actedAt !== 'number'
  ) {
    throw new InvalidImportError('occurrence invalide');
  }
  return {
    id: raw.id,
    reminderId: raw.reminderId,
    scheduledFor: raw.scheduledFor,
    action: (raw.action as Occurrence['action']) ?? 'done',
    actedAt: raw.actedAt,
  };
}

/** Vérifie et reconstruit une catégorie. */
function parseCategory(value: unknown): Category {
  if (typeof value !== 'object' || value === null) {
    throw new InvalidImportError('catégorie invalide');
  }
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.name !== 'string' ||
    typeof raw.color !== 'string' ||
    typeof raw.icon !== 'string'
  ) {
    throw new InvalidImportError('catégorie invalide');
  }
  return { id: raw.id, name: raw.name, color: raw.color, icon: raw.icon };
}

/**
 * Analyse un texte JSON et renvoie la sauvegarde validée.
 * Lève `InvalidImportError` si le fichier est illisible ou incomplet.
 */
export function parseImportPayload(text: string): ExportPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InvalidImportError('Le fichier n\u2019est pas un JSON valide.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new InvalidImportError('Le fichier ne contient pas de sauvegarde.');
  }
  const raw = parsed as Record<string, unknown>;
  if (raw.version !== EXPORT_VERSION) {
    throw new InvalidImportError('Version de sauvegarde non reconnue.');
  }
  if (!Array.isArray(raw.reminders)) {
    throw new InvalidImportError('La liste des rappels est absente.');
  }
  const rawSettings = typeof raw.settings === 'object' && raw.settings !== null ? raw.settings as Record<string, unknown> : {};
  if (rawSettings['assistant_daily_v1'] !== undefined) {
    try {
      if (typeof rawSettings['assistant_daily_v1'] !== 'string') throw new Error('invalid');
      parseDailyData(rawSettings['assistant_daily_v1']);
    } catch { throw new InvalidImportError('Les données quotidiennes de cette sauvegarde sont invalides.'); }
  }
  return {
    version: EXPORT_VERSION,
    exportedAt: typeof raw.exportedAt === 'number' ? raw.exportedAt : 0,
    reminders: raw.reminders.map(parseReminder),
    occurrences: Array.isArray(raw.occurrences) ? raw.occurrences.map(parseOccurrence) : [],
    categories: Array.isArray(raw.categories) ? raw.categories.map(parseCategory) : [],
    settings:
      typeof raw.settings === 'object' && raw.settings !== null
        ? (raw.settings as Record<string, string>)
        : {},
  };
}

/**
 * Applique une sauvegarde validée à la base : remplacement complet des
 * données (rappels, occurrences, catégories, réglages), puis réconciliation
 * des notifications pour reprogrammer les rappels actifs sur cet appareil.
 */
export async function applyImportPayload(
  db: SQLiteDatabase,
  payload: ExportPayload,
  options: { now?: () => number } = {},
): Promise<ImportReport> {
  const now = options.now ?? (() => Date.now());
  const reminders = createReminderRepository(db);
  const occurrences = createOccurrenceRepository(db);
  const categories = createCategoryRepository(db);
  const settings = createSettingsRepository(db);

  if (payload.settings['assistant_daily_v1'] !== undefined) {
    try { parseDailyData(payload.settings['assistant_daily_v1']); }
    catch { throw new InvalidImportError('Les données quotidiennes de cette sauvegarde sont invalides.'); }
  }

  // Les anciennes relances ne doivent pas survivre aux tâches remplacées.
  await cancelAllFollowUps();

  // Remplacement complet, dans l'ordre des clés étrangères :
  // occurrences et rappels d'abord, puis catégories, puis réinsertion.
  occurrences.removeAll();
  reminders.removeAll();
  categories.removeAll();

  // Les catégories doivent exister avant les rappels (clé étrangère).
  for (const category of payload.categories) {
    categories.create(category);
  }
  for (const reminder of payload.reminders) {
    reminders.create({ ...reminder, notificationIds: [] });
  }
  for (const occurrence of payload.occurrences) {
    occurrences.create(occurrence);
  }
  if (Object.keys(payload.settings).length > 0) {
    settings.setMany(payload.settings);
  }

  // Une sauvegarde peut remplacer les lieux : retire les anciennes zones et
  // restaure uniquement les zones autorisées par le téléphone.
  try {
    const { reconcilePlaceReminders } = await import('./placeReminderService');
    await reconcilePlaceReminders(createDailyDataService(db));
  } catch {
    // Les données restent importées ; la localisation peut être indisponible.
  }

  // Restaure les horaires propres à cette sauvegarde sans demander de nouvelles permissions.
  if (payload.settings['assistant_daily_v1']) {
    try {
      const daily = createDailyDataService(db).read();
      if (await hasDailyNotifications()) {
        await syncRoutineNotifications(daily.routines);
        if (daily.focus && daily.focus.endAt > now()) await scheduleFocus(daily.focus.endAt, daily.focus.label);
        else await cancelFocus();
      }
    } catch {
      // Les données importées restent accessibles si les services système échouent.
    }
  }

  // Les notifications de l'appareil précédent n'existent pas ici : la
  // réconciliation reprogramme tous les rappels actifs depuis la base.
  const service = await getReminderService();
  await service.reconcileNotifications();
  // L'horloge n'est utilisée que pour d'éventuels besoins futurs.
  void now();

  return {
    reminders: payload.reminders.length,
    occurrences: payload.occurrences.length,
    categories: payload.categories.length,
  };
}

/**
 * Exporte les données de la base vers un fichier JSON partagé via la feuille
 * de partage du système (l'utilisateur choisit où l'enregistrer).
 * Renvoie le nom du fichier créé, ou lève en cas d'échec d'écriture.
 */
export async function exportDataToFile(db: SQLiteDatabase): Promise<string> {
  const payload = buildExportPayload(db, Date.now());
  const fileName = `rappels-export-${new Date(payload.exportedAt).toISOString().slice(0, 10)}.json`;
  const cacheDir = FileSystem.cacheDirectory;
  if (cacheDir === null) {
    throw new Error('Le stockage temporaire est indisponible.');
  }
  const fileUri = `${cacheDir}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  await Sharing.shareAsync(fileUri, { mimeType: 'application/json' });
  return fileName;
}

/**
 * Exporte toutes les données de l'application (base réelle) vers un fichier
 * JSON partagé via la feuille de partage du système.
 * Renvoie le nom du fichier créé, ou lève en cas d'échec d'écriture.
 */
export async function exportAllData(): Promise<string> {
  const db = await getDatabase();
  return exportDataToFile(db);
}

/**
 * Ouvre le sélecteur de fichiers, lit le JSON choisi et l'importe dans la
 * base réelle. Renvoie le bilan de l'import, ou lève `InvalidImportError`
 * (message affiché à l'utilisateur par l'écran de réglages).
 */
export async function importFromPicker(): Promise<ImportReport> {
  const db = await getDatabase();
  return importDataFromFilePicker(db);
}

/**
 * Ouvre le sélecteur de fichiers, lit le JSON choisi et l'importe.
 * Renvoie le bilan de l'import, ou lève `InvalidImportError` si le fichier
 * est invalide (message affiché à l'utilisateur par l'écran de réglages).
 */
export async function importDataFromFilePicker(db: SQLiteDatabase): Promise<ImportReport> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) {
    // Sélection annulée : pas une erreur, on ne fait rien.
    throw new InvalidImportError('import-annule');
  }
  const asset = result.assets[0];
  if (asset === undefined || typeof asset.uri !== 'string') {
    throw new InvalidImportError('Fichier illisible.');
  }
  const text = await FileSystem.readAsStringAsync(asset.uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return applyImportPayload(db, parseImportPayload(text));
}
