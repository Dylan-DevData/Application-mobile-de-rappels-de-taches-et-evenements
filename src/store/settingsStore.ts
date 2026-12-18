import { create } from 'zustand';

/** Préférence de thème choisie par l'utilisateur. */
export type ThemePreference = 'light' | 'dark' | 'system';
export type AssistantTone = 'calm' | 'friendly' | 'direct';

/** Civilité choisie à l'onboarding, utilisée par la voix de l'alarme. */
export type Civility = 'monsieur' | 'madame' | 'none';

/** Profil de l'utilisateur (civilité + prénom). */
export interface UserProfile {
  civility: Civility;
  /** Prénom saisi par l'utilisateur, vide s'il n'a rien indiqué. */
  firstName: string;
}

/** Vitesses de voix proposées dans les réglages (valeur expo-speech). */
export const SPEECH_RATE_PRESETS = {
  slow: 0.75,
  normal: 1,
  fast: 1.3,
} as const;

/** Clés des vitesses prédéfinies. */
export type SpeechRatePreset = keyof typeof SPEECH_RATE_PRESETS;

/** Retrouve la clé de préréglage la plus proche d'une vitesse arbitraire. */
export function speechRateToPreset(rate: number): SpeechRatePreset {
  const entries = Object.entries(SPEECH_RATE_PRESETS) as [SpeechRatePreset, number][];
  let best: SpeechRatePreset = 'normal';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [key, value] of entries) {
    const distance = Math.abs(value - rate);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = key;
    }
  }
  return best;
}

/**
 * Fonction de persistance injectée par `settingsService` au démarrage :
 * chaque réglage modifié est immédiatement écrit dans la table `settings`
 * de SQLite. Le store reste indépendant d'Expo (testable partout) : la
 * persistance passe par ce point d'injection, jamais par un import direct.
 */
export type SettingsPersister = (key: string, value: string) => void;

/** Persister courant (null tant que la base n'est pas prête). */
let persister: SettingsPersister | null = null;

/** Enregistre (ou retire avec null) la fonction de persistance des réglages. */
export function registerSettingsPersister(next: SettingsPersister | null): void {
  persister = next;
}

/** Écrit un réglage via le persister, sans jamais faire planter l'interface. */
function persist(key: string, value: string): void {
  if (persister === null) {
    return;
  }
  try {
    persister(key, value);
  } catch {
    // L'écriture peut échouer (base fermée, disque plein) : le réglage reste
    // actif en mémoire et sera réécrit à la prochaine modification.
  }
}

/** Valeurs sérialisables des réglages, telles que stockées en base. */
export interface PersistedSettings {
  assistantTone?: AssistantTone;
  assistantVoice?: string;
  theme?: ThemePreference;
  profile?: UserProfile;
  voiceEnabled?: boolean;
  speechRate?: number;
  wakeHour?: number;
  sleepHour?: number;
  defaultHour?: number;
  onboarded?: boolean;
  /** Alarme plein écran Android (phase 10, désactivée par défaut). */
  fullScreenAlarm?: boolean;
}

interface SettingsState {
  assistantTone: AssistantTone;
  assistantVoice: string;
  setAssistantTone: (tone: AssistantTone) => void;
  setAssistantVoice: (voice: string) => void;
  /** Vrai quand les réglages ont été chargés depuis la base. */
  settingsLoaded: boolean;
  /** Thème actuellement sélectionné. */
  theme: ThemePreference;
  /** Profil de l'utilisateur (civilité, prénom). */
  profile: UserProfile;
  /** La voix lit-elle les rappels à voix haute ? */
  voiceEnabled: boolean;
  /** Vitesse de lecture de la voix (1 = normale, bornée 0.1 à 2). */
  speechRate: number;
  /** Heure de réveil (0-23). */
  wakeHour: number;
  /** Heure de coucher (0-23). */
  sleepHour: number;
  /** Heure par défaut des rappels créés sans heure (0-23). */
  defaultHour: number;
  /** Vrai quand l'onboarding est terminé. */
  onboarded: boolean;
  /** Alarme plein écran Android (Notifee), désactivée par défaut. */
  fullScreenAlarm: boolean;
  /** Change la préférence de thème. */
  setTheme: (theme: ThemePreference) => void;
  /** Met à jour le profil de l'utilisateur. */
  setProfile: (profile: UserProfile) => void;
  /** Active ou coupe la lecture vocale. */
  setVoiceEnabled: (enabled: boolean) => void;
  /** Change la vitesse de lecture (bornée 0.1 à 2). */
  setSpeechRate: (rate: number) => void;
  /** Heure de réveil (0-23), utilisée par l'onboarding et les listes. */
  setWakeHour: (hour: number) => void;
  /** Heure de coucher (0-23). */
  setSleepHour: (hour: number) => void;
  /** Heure par défaut des rappels créés sans heure (0-23). */
  setDefaultHour: (hour: number) => void;
  /** Marque l'onboarding comme terminé. */
  setOnboarded: (onboarded: boolean) => void;
  /** Active ou désactive l'alarme plein écran (bascule le planificateur). */
  setFullScreenAlarm: (enabled: boolean) => void;
  /**
   * Applique des réglages chargés depuis la base SANS les réécrire
   * (évite la boucle de persistance au démarrage).
   */
  hydrate: (values: PersistedSettings) => void;
}

/** Bornes une heure entre 0 et 23. */
function clampHour(hour: number): number {
  return Math.min(Math.max(Math.round(hour), 0), 23);
}

/**
 * Réglages globaux de l'application (Zustand), persistés en SQLite via
 * `settingsService` (qui enregistre le persister au démarrage).
 */
export const useSettingsStore = create<SettingsState>()((set) => ({
  assistantTone: 'calm',
  assistantVoice: '',
  setAssistantTone: (assistantTone) => {
    set({ assistantTone });
    persist('assistantTone', assistantTone);
  },
  setAssistantVoice: (assistantVoice) => {
    set({ assistantVoice });
    persist('assistantVoice', assistantVoice);
  },
  theme: 'system',
  profile: { civility: 'none', firstName: '' },
  voiceEnabled: true,
  speechRate: SPEECH_RATE_PRESETS.normal,
  wakeHour: 7,
  sleepHour: 22,
  defaultHour: 9,
  onboarded: false,
  fullScreenAlarm: false,
  settingsLoaded: false,

  setTheme: (theme) => {
    set({ theme });
    persist('theme', theme);
  },
  setProfile: (profile) => {
    set({ profile });
    persist('profile', JSON.stringify(profile));
  },
  setVoiceEnabled: (voiceEnabled) => {
    set({ voiceEnabled });
    persist('voiceEnabled', voiceEnabled ? '1' : '0');
  },
  setSpeechRate: (rate) => {
    // La vitesse expo-speech doit rester entre 0.1 et 2 : on borne côté store
    // pour que toute l'application reçoive toujours une valeur valide.
    const clamped = Math.min(Math.max(rate, 0.1), 2);
    set({ speechRate: clamped });
    persist('speechRate', String(clamped));
  },
  setWakeHour: (hour) => {
    const clamped = clampHour(hour);
    set({ wakeHour: clamped });
    persist('wakeHour', String(clamped));
  },
  setSleepHour: (hour) => {
    const clamped = clampHour(hour);
    set({ sleepHour: clamped });
    persist('sleepHour', String(clamped));
  },
  setDefaultHour: (hour) => {
    const clamped = clampHour(hour);
    set({ defaultHour: clamped });
    persist('defaultHour', String(clamped));
  },
  setOnboarded: (onboarded) => {
    set({ onboarded });
    persist('onboarded', onboarded ? '1' : '0');
  },
  setFullScreenAlarm: (fullScreenAlarm) => {
    set({ fullScreenAlarm });
    persist('fullScreenAlarm', fullScreenAlarm ? '1' : '0');
  },
  hydrate: (values) => {
    // Fusion sans persistance : ces valeurs VIENNENT de la base.
    set(values);
  },
}));
