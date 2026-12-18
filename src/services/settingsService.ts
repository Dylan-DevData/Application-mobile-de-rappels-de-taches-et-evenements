import { getDatabase } from '@/db/client';
import { createSettingsRepository } from '@/repositories/settingsRepository';
import {
  registerSettingsPersister,
  SPEECH_RATE_PRESETS,
  useSettingsStore,
  type Civility,
  type AssistantTone,
  type PersistedSettings,
  type ThemePreference,
} from '@/store/settingsStore';

/**
 * Service des réglages : charge les préférences depuis la table `settings`
 * au démarrage de l'application, puis enregistre une fonction de persistance
 * pour que chaque modification du store soit immédiatement écrite en base.
 * C'est le SEUL module qui relie le store Zustand à la base SQLite.
 */

/** Civilités valides, pour ignorer les valeurs corrompues. */
const VALID_CIVILITIES: Civility[] = ['monsieur', 'madame', 'none'];

/** Thèmes valides. */
const VALID_THEMES: ThemePreference[] = ['light', 'dark', 'system'];

/** Convertit une valeur texte en booléen ('1' = vrai). */
function parseBoolean(raw: string | undefined): boolean | undefined {
  if (raw === undefined) {
    return undefined;
  }
  return raw === '1';
}

/** Convertit une valeur texte en nombre, ou undefined si invalide. */
function parseNumber(raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/** Convertit une valeur texte en heure bornée (0-23), ou undefined. */
function parseHour(raw: string | undefined): number | undefined {
  const value = parseNumber(raw);
  if (value === undefined) {
    return undefined;
  }
  return Math.min(Math.max(Math.round(value), 0), 23);
}

/** Reconstruit le profil depuis son JSON, en ignorant les formes invalides. */
function parseProfile(raw: string | undefined): PersistedSettings['profile'] {
  if (raw === undefined) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return undefined;
    }
    const candidate = parsed as { civility?: unknown; firstName?: unknown };
    const civility =
      typeof candidate.civility === 'string' && VALID_CIVILITIES.includes(candidate.civility as Civility)
        ? (candidate.civility as Civility)
        : 'none';
    const firstName = typeof candidate.firstName === 'string' ? candidate.firstName : '';
    return { civility, firstName };
  } catch {
    // JSON corrompu : on retombe sur le profil par défaut, sans planter.
    return undefined;
  }
}

/** Convertit la vitesse stockée en valeur bornée entre 0.1 et 2. */
function parseSpeechRate(raw: string | undefined): number | undefined {
  const value = parseNumber(raw);
  if (value === undefined) {
    return undefined;
  }
  return Math.min(Math.max(value, 0.1), 2);
}

/** Convertit le thème stocké en préférence valide, ou undefined. */
function parseTheme(raw: string | undefined): ThemePreference | undefined {
  return raw !== undefined && VALID_THEMES.includes(raw as ThemePreference)
    ? (raw as ThemePreference)
    : undefined;
}

/**
 * Charge les réglages depuis la base, les applique au store (sans les
 * réécrire), puis enregistre la persistance en écriture immédiate.
 * À appeler une seule fois, au démarrage, avant d'afficher les écrans.
 */
export async function loadSettingsIntoStore(): Promise<void> {
  const db = await getDatabase();
  const repository = createSettingsRepository(db);
  const raw = repository.getAll();

  const values: PersistedSettings = {
    assistantTone: ['calm', 'friendly', 'direct'].includes(raw['assistantTone'] ?? '')
      ? raw['assistantTone'] as AssistantTone : undefined,
    assistantVoice: raw['assistantVoice'],
    theme: parseTheme(raw['theme']),
    profile: parseProfile(raw['profile']),
    voiceEnabled: parseBoolean(raw['voiceEnabled']),
    speechRate: parseSpeechRate(raw['speechRate']),
    wakeHour: parseHour(raw['wakeHour']),
    sleepHour: parseHour(raw['sleepHour']),
    defaultHour: parseHour(raw['defaultHour']),
    onboarded: parseBoolean(raw['onboarded']),
    fullScreenAlarm: parseBoolean(raw['fullScreenAlarm']),
  };
  // On retire les champs absents pour ne pas écraser les valeurs par défaut.
  const defined = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as PersistedSettings;

  registerSettingsPersister((key, value) => {
    repository.set(key, value);
  });
  useSettingsStore.getState().hydrate(defined);
  useSettingsStore.setState({ settingsLoaded: true });
}

/**
 * Renvoie le réglage de vitesse par défaut, utilisé par l'onboarding et
 * l'écran de réglages (utile pour les tests et l'affichage).
 */
export function defaultSpeechRate(): number {
  return SPEECH_RATE_PRESETS.normal;
}
