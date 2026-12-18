import type { SQLiteDatabase } from 'expo-sqlite';
import { getDatabase } from '@/db/client';
import { createSettingsRepository } from '@/repositories/settingsRepository';
import { createId } from '@/utils/ids';

export interface MemoryNote { id: string; subject: string; detail: string }
export interface Habit { id: string; title: string; days: string[] }
export interface ProjectStep { id: string; title: string; done: boolean }
export interface Project { id: string; title: string; steps: ProjectStep[] }
export interface PlaceReminder { id: string; title: string; address: string; latitude: number; longitude: number; radius: number; armed: boolean }
export interface RoutineSettings {
  morningEnabled: boolean; morningHour: number; eveningEnabled: boolean; eveningHour: number;
  followUpCount: number; followUpMinutes: number;
}
export interface DailyData {
  memories: MemoryNote[]; habits: Habit[]; projects: Project[];
  routines: RoutineSettings; focus: { endAt: number; label: string } | null;
  places: PlaceReminder[];
}

const KEY = 'assistant_daily_v1';
export const DEFAULT_ROUTINES: RoutineSettings = {
  morningEnabled: false, morningHour: 8, eveningEnabled: false, eveningHour: 20,
  followUpCount: 0, followUpMinutes: 60,
};
export function localDay(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Valide une sauvegarde avant qu'elle puisse remplacer les données locales. */
export function parseDailyData(raw: string | null): DailyData {
    if (raw === null) return { memories: [], habits: [], projects: [], routines: { ...DEFAULT_ROUTINES }, focus: null, places: [] };
    // Ne jamais écraser une sauvegarde illisible avec un objet vide.
    const value = JSON.parse(raw) as Partial<DailyData>;
    if (!value || typeof value !== 'object' || !Array.isArray(value.memories) ||
        !Array.isArray(value.habits) || !Array.isArray(value.projects)) throw new Error('Données quotidiennes illisibles');
    if (value.memories.some((item) => !item || typeof item.id !== 'string' || typeof item.subject !== 'string' || typeof item.detail !== 'string') ||
        value.habits.some((item) => !item || typeof item.id !== 'string' || typeof item.title !== 'string' || !Array.isArray(item.days) || item.days.some((day) => typeof day !== 'string')) ||
        value.projects.some((item) => !item || typeof item.id !== 'string' || typeof item.title !== 'string' || !Array.isArray(item.steps) ||
          item.steps.some((step) => !step || typeof step.id !== 'string' || typeof step.title !== 'string' || typeof step.done !== 'boolean')) ||
        (value.places !== undefined && (!Array.isArray(value.places) || value.places.some((item) =>
          !item || typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.address !== 'string' ||
          !Number.isFinite(item.latitude) || Math.abs(item.latitude) > 90 || !Number.isFinite(item.longitude) || Math.abs(item.longitude) > 180 ||
          !Number.isFinite(item.radius) || item.radius <= 0 || typeof item.armed !== 'boolean'))) ||
        (value.focus != null && (!Number.isFinite(value.focus.endAt) || typeof value.focus.label !== 'string')) ||
        (value.routines !== undefined && (!value.routines || typeof value.routines !== 'object' ||
          typeof value.routines.morningEnabled !== 'boolean' || typeof value.routines.eveningEnabled !== 'boolean' ||
          !Number.isInteger(value.routines.morningHour) || value.routines.morningHour < 0 || value.routines.morningHour > 23 ||
          !Number.isInteger(value.routines.eveningHour) || value.routines.eveningHour < 0 || value.routines.eveningHour > 23 ||
          !Number.isInteger(value.routines.followUpCount) || value.routines.followUpCount < 0 || value.routines.followUpCount > 3 ||
          !Number.isInteger(value.routines.followUpMinutes) || value.routines.followUpMinutes < 10 || value.routines.followUpMinutes > 1440))) {
      throw new Error('Données quotidiennes illisibles');
    }
    return { memories: value.memories, habits: value.habits, projects: value.projects,
      routines: { ...DEFAULT_ROUTINES, ...value.routines }, focus: value.focus ?? null, places: value.places ?? [] };
}

/** Les données restent dans la base locale et suivent la sauvegarde existante. */
export function createDailyDataService(db: SQLiteDatabase) {
  const repo = createSettingsRepository(db);
  function read(): DailyData { return parseDailyData(repo.get(KEY)); }
  function update(change: (data: DailyData) => DailyData): DailyData {
    let updated: DailyData | null = null;
    db.withTransactionSync(() => {
      updated = change(read());
      repo.set(KEY, JSON.stringify(updated));
    });
    if (!updated) throw new Error('Impossible d’enregistrer les données.');
    return updated;
  }
  function saveMemory(subject: string, detail: string, id?: string): DailyData {
    if (!subject.trim() || !detail.trim()) throw new Error('Sujet et note nécessaires');
    return update((data) => ({ ...data, memories: id
      ? data.memories.map((item) => item.id === id ? { ...item, subject: subject.trim(), detail: detail.trim() } : item)
      : [...data.memories, { id: createId(), subject: subject.trim(), detail: detail.trim() }] }));
  }
  function removeMemory(id: string): DailyData {
    return update((data) => ({ ...data, memories: data.memories.filter((item) => item.id !== id) }));
  }
  function addHabit(title: string): DailyData {
    if (!title.trim()) throw new Error('Nom nécessaire');
    return update((data) => ({ ...data, habits: [...data.habits, { id: createId(), title: title.trim(), days: [] }] }));
  }
  function toggleHabit(id: string, day = localDay()): DailyData {
    return update((data) => ({ ...data, habits: data.habits.map((item) => item.id !== id ? item : {
      ...item, days: item.days.includes(day) ? item.days.filter((value) => value !== day) : [...item.days, day],
    }) }));
  }
  function removeHabit(id: string): DailyData {
    return update((data) => ({ ...data, habits: data.habits.filter((item) => item.id !== id) }));
  }
  function addProject(title: string, steps: string[]): DailyData {
    const clean = steps.map((step) => step.trim()).filter(Boolean);
    if (!title.trim() || !clean.length) throw new Error('Titre et étapes nécessaires');
    return update((data) => ({ ...data, projects: [...data.projects, { id: createId(), title: title.trim(),
      steps: clean.map((step) => ({ id: createId(), title: step, done: false })) }] }));
  }
  function toggleStep(projectId: string, stepId: string): DailyData {
    return update((data) => ({ ...data, projects: data.projects.map((project) => project.id !== projectId ? project : {
      ...project, steps: project.steps.map((step) => step.id === stepId ? { ...step, done: !step.done } : step),
    }) }));
  }
  function removeProject(id: string): DailyData {
    return update((data) => ({ ...data, projects: data.projects.filter((item) => item.id !== id) }));
  }
  function setRoutines(routines: RoutineSettings): DailyData { return update((data) => ({ ...data, routines })); }
  function setFocus(focus: DailyData['focus']): DailyData { return update((data) => ({ ...data, focus })); }
  function setPlaces(places: PlaceReminder[]): DailyData { return update((data) => ({ ...data, places })); }
  function claimPlace(id: string): PlaceReminder | null {
    let claimed: PlaceReminder | null = null;
    update((data) => ({ ...data, places: data.places.map((item) => {
      if (item.id !== id || !item.armed) return item;
      claimed = item;
      return { ...item, armed: false };
    }) }));
    return claimed;
  }
  function setPlaceArmed(id: string, armed: boolean): DailyData {
    return update((data) => ({ ...data, places: data.places.map((item) => item.id === id ? { ...item, armed } : item) }));
  }
  function countCompleted(start: number, end: number): number {
    return db.getFirstSync<{ count: number }>("SELECT COUNT(*) AS count FROM occurrences WHERE action = 'done' AND acted_at >= ? AND acted_at < ?", [start, end])?.count ?? 0;
  }
  return { read, saveMemory, removeMemory, addHabit, toggleHabit, removeHabit, addProject, toggleStep, removeProject, setRoutines, setFocus, setPlaces, claimPlace, setPlaceArmed, countCompleted };
}

export async function getDailyDataService() { return createDailyDataService(await getDatabase()); }

/** Propositions locales à vérifier et modifier avant enregistrement. */
export function suggestSteps(title: string): string[] {
  if (/voyage|voyager/i.test(title)) return ['Vérifier les documents', 'Organiser le transport', 'Préparer les bagages'];
  if (/d[ée]m[ée]nag/i.test(title)) return ['Faire la liste des affaires', 'Prévoir le transport', 'Préparer les cartons'];
  return ['Définir ce qui doit être fait', 'Préparer ce dont j’ai besoin', 'Réaliser et vérifier'];
}
