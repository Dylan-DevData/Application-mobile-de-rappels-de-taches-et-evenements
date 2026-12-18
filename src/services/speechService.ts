import * as Speech from 'expo-speech';

import { fr } from '@/i18n/fr';

/**
 * Service de synthèse vocale : lit le message de l'alarme à voix haute.
 * Le texte est construit sans expo-speech (fonction pure, testable), puis
 * lu par `speakAlarmMessage`.
 */

/** Profil de l'utilisateur, tel que stocké dans les réglages. */
export interface VoiceProfile {
  /** Civilité choisie à l'onboarding : 'monsieur' | 'madame' | 'none'. */
  civility: 'monsieur' | 'madame' | 'none';
  /** Prénom de l'utilisateur, vide s'il n'a rien saisi. */
  firstName: string;
}

/** Options de lecture vocale. */
export interface SpeakOptions {
  voice?: string;
  /** Vitesse de lecture (1 = normale). Doit rester entre 0.1 et 2. */
  rate?: number;
  /** Appelé quand la lecture est terminée naturellement. */
  onDone?: () => void;
}

/**
 * Construit le message parlé de l'alarme, par exemple :
 * « Monsieur Dylan, vous avez : appeler le fournisseur ».
 * Sans prénom ou sans civilité, la forme neutre est :
 * « Vous avez : appeler le fournisseur ».
 */
export function buildAlarmMessage(profile: VoiceProfile, title: string): string {
  const firstName = profile.firstName.trim();
  const hasName = firstName.length > 0;

  if (profile.civility === 'monsieur' && hasName) {
    return `${fr.voice.civilityMonsieur} ${firstName}, ${fr.voice.youHaveNamed} ${title}`;
  }
  if (profile.civility === 'madame' && hasName) {
    return `${fr.voice.civilityMadame} ${firstName}, ${fr.voice.youHaveNamed} ${title}`;
  }
  return `${fr.voice.youHaveAlone} ${title}`;
}

/** Heures de référence de la salutation (issues des réglages). */
export interface GreetingHours {
  /** Heure de réveil de l'utilisateur (0-23). */
  wakeHour: number;
  /** Heure de coucher de l'utilisateur (0-23). */
  sleepHour: number;
}

/**
 * Construit le message d'accueil vocal prononcé à l'ouverture de
 * l'application, par exemple « Bonjour Monsieur Dylan ! Voici vos rappels. ».
 * La salutation suit les horaires de l'utilisateur : entre le coucher et le
 * réveil (soir/nuit), on dit « Bonsoir », sinon « Bonjour ». `hour` est
 * injectable pour les tests ; l'heure locale en production.
 */
export function buildGreeting(
  profile: VoiceProfile,
  hours: GreetingHours,
  hour: number = new Date().getHours(),
): string {
  const salutation =
    hour >= hours.sleepHour || hour < hours.wakeHour
      ? fr.voice.greetingNight
      : fr.voice.greetingDay;

  const firstName = profile.firstName.trim();
  const withName = firstName.length > 0;
  const address =
    withName && profile.civility === 'monsieur'
      ? `${fr.voice.civilityMonsieur} ${firstName}`
      : withName && profile.civility === 'madame'
        ? `${fr.voice.civilityMadame} ${firstName}`
        : firstName.length > 0
          ? firstName
          : '';

  const template = address.length > 0 ? fr.voice.greetingNamed : fr.voice.greetingAlone;
  return template.replace('{salutation}', salutation).replace('{name}', address);
}

/**
 * Lit un message à voix haute en français.
 * La lecture précédente est arrêtée d'abord, pour éviter le chevauchement.
 */
export function speakAlarmMessage(message: string, options: SpeakOptions = {}): void {
  Speech.stop();
  Speech.speak(message, {
    language: 'fr-FR',
    // La vitesse expo-speech est bornée : on borne aussi côté applicatif.
    rate: Math.min(Math.max(options.rate ?? 1, 0.1), 2),
    ...(options.voice ? { voice: options.voice } : {}),
    onDone: options.onDone,
  });
}

/** Arrête la lecture vocale en cours (sans erreur s'il n'y en a pas). */
export function stopSpeaking(): void {
  Speech.stop();
}
