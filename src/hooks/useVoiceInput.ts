import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

/**
 * Saisie vocale en français avec expo-speech-recognition.
 * Gère la permission micro, la transcription en direct (intermédiaire),
 * et expose des états simples pour l'interface :
 * - `listening` : le micro est actif ;
 * - `transcript` : transcription en cours ;
 * - `error` : 'denied' (permission refusée), 'unavailable' (service absent)
 *   ou 'failed' (erreur pendant l'écoute).
 * En cas de permission refusée, l'écran bascule élégamment vers le clavier.
 */

/** Types d'erreur remontées à l'interface. */
export type VoiceInputError = 'denied' | 'unavailable' | 'failed';

/** Options du hook. */
export interface UseVoiceInputOptions {
  /** Appelé quand l'utilisateur arrête l'écoute avec une transcription finale. */
  onFinalTranscript?: (transcript: string) => void;
  /** Langue de reconnaissance (fr-FR par défaut). */
  lang?: string;
}

/** État renvoyé par le hook vocal. */
export interface VoiceInputState {
  listening: boolean;
  transcript: string;
  error: VoiceInputError | null;
  /** Demande la permission si besoin puis démarre l'écoute. */
  start: () => Promise<void>;
  /** Arrête l'écoute et finalise la transcription. */
  stop: () => void;
  /** Remet la transcription et l'erreur à zéro. */
  reset: () => void;
}

/** Crée le hook de saisie vocale. */
export function useVoiceInput(options: UseVoiceInputOptions = {}): VoiceInputState {
  const { onFinalTranscript, lang = 'fr-FR' } = options;
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<VoiceInputError | null>(null);
  // Les résultats finaux peuvent arriver en plusieurs segments et même après
  // stop() : on les rassemble jusqu'à l'événement de fin de session.
  const lastFinalRef = useRef('');
  // Meilleure transcription partielle : certains moteurs (mode continu)
  // ne « finalisent » jamais, elle sert de repli à la fin de la session.
  const lastPartialRef = useRef('');
  // Évite de livrer deux fois la même transcription (result + end, end multiples).
  const deliveredRef = useRef(false);

  useSpeechRecognitionEvent('start', () => {
    setListening(true);
  });

  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    // Repli : si aucun résultat définitif n'a jamais été livré, on transmet
    // la meilleure transcription partielle — sinon l'aperçu et le bouton
    // « Créer » n'apparaîtraient jamais sur ces moteurs.
    const fallback = lastPartialRef.current.trim();
    if (!deliveredRef.current && fallback) {
      deliveredRef.current = true;
      onFinalTranscript?.(fallback);
    }
  });

  useSpeechRecognitionEvent('result', (event) => {
    // La transcription la plus probable est la première alternative.
    const transcript = event.results[0]?.transcript ?? '';
    if (event.isFinal) {
      lastFinalRef.current = [lastFinalRef.current, transcript].filter(Boolean).join(' ');
      setTranscript(lastFinalRef.current);
      // Livraison immédiate : l'aperçu et le bouton « Créer » apparaissent
      // sans attendre la fin de la session.
      const finalText = lastFinalRef.current.trim();
      if (finalText) {
        deliveredRef.current = true;
        onFinalTranscript?.(finalText);
      }
    } else {
      lastPartialRef.current = transcript;
      setTranscript([lastFinalRef.current, transcript].filter(Boolean).join(' '));
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    // « no-speech » n'est pas une vraie erreur pour l'utilisateur :
    // il n'a simplement rien dit.
    if (event.error === 'no-speech') {
      return;
    }
    setError('failed');
    setListening(false);
  });

  useEffect(() => {
    // À la fermeture de l'écran, on s'assure que le micro est relâché.
    return () => {
      ExpoSpeechRecognitionModule.abort();
    };
  }, []);

  /** Démarre l'écoute après vérification de la permission. */
  const start = useCallback(async () => {
    setError(null);
    setTranscript('');
    lastFinalRef.current = '';
    lastPartialRef.current = '';
    deliveredRef.current = false;
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      setError('denied');
      return;
    }
    // Mise à jour optimiste : l'interface affiche l'écoute tout de suite.
    // Les événements natifs « end » ou « error » remettent l'état à faux.
    setListening(true);
    ExpoSpeechRecognitionModule.start({
      lang,
      interimResults: true,
      continuous: true,
      maxAlternatives: 1,
    });
  }, [lang]);

  /** Arrête l'écoute et transmet la transcription finale. */
  const stop = useCallback(() => {
    ExpoSpeechRecognitionModule.stop();
    setListening(false);
  }, []);

  /** Remet l'état vocal à zéro sans toucher au micro. */
  const reset = useCallback(() => {
    setTranscript('');
    setError(null);
    lastFinalRef.current = '';
    lastPartialRef.current = '';
    // On abandonne l'écoute : bloque toute livraison tardive d'un segment
    // qui arriverait après la bascule vers le clavier.
    deliveredRef.current = true;
  }, []);

  return { listening, transcript, error, start, stop, reset };
}
