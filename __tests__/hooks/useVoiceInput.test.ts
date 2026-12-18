import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useVoiceInput } from '@/hooks/useVoiceInput';

import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

/**
 * Tests du hook de saisie vocale : événements start / result / end / error
 * simulés, permission refusée, transcription finale transmise à l'arrêt.
 */

/** Listeners enregistrés par le hook, pour déclencher les événements natifs. */
const mockListeners = new Map<string, (event: unknown) => void>();

/** Déclenche un événement natif de reconnaissance vocale. */
function emit(eventName: string, event: unknown = null): void {
  const listener = mockListeners.get(eventName);
  if (!listener) {
    throw new Error(`aucun listener pour ${eventName}`);
  }
  listener(event);
}

jest.mock('expo-speech-recognition', () => {
  const start = jest.fn();
  return {
    ExpoSpeechRecognitionModule: {
      start,
      stop: jest.fn(),
      abort: jest.fn(),
      requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    },
    useSpeechRecognitionEvent: (eventName: string, listener: (event: unknown) => void) => {
      mockListeners.set(eventName, listener);
    },
  };
});

describe('useVoiceInput', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListeners.clear();
  });

  it('passe en écoute au démarrage et suit la transcription', async () => {
    const { result } = renderHook(() => useVoiceInput());

    await act(async () => {
      await result.current.start();
    });

    expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'fr-FR', interimResults: true }),
    );
    expect(result.current.listening).toBe(true);

    act(() => {
      emit('result', { results: [{ transcript: 'Rappelle-moi', confidence: 0.9, segments: [] }], isFinal: false });
    });
    expect(result.current.transcript).toBe('Rappelle-moi');

    act(() => {
      emit('end', null);
    });
    expect(result.current.listening).toBe(false);
  });

  it('transmet la transcription finale à l\u2019arrêt de l\u2019écoute', async () => {
    const onFinalTranscript = jest.fn();
    const { result } = renderHook(() => useVoiceInput({ onFinalTranscript }));

    await act(async () => {
      await result.current.start();
    });
    act(() => {
      emit('result', {
        results: [{ transcript: 'Appeler maman demain à 18h', confidence: 0.9, segments: [] }],
        isFinal: true,
      });
    });
    act(() => {
      result.current.stop();
      emit('end');
    });

    expect(ExpoSpeechRecognitionModule.stop).toHaveBeenCalled();
    expect(onFinalTranscript).toHaveBeenCalledWith('Appeler maman demain à 18h');
  });

  it('livre chaque segment définitif immédiatement, même après stop', async () => {
    const onFinalTranscript = jest.fn();
    const { result } = renderHook(() => useVoiceInput({ onFinalTranscript }));
    await act(async () => { await result.current.start(); });
    act(() => {
      emit('result', { results: [{ transcript: 'Appeler Paul à 10h' }], isFinal: true });
    });
    // Premier segment : l'aperçu est livré sans attendre la fin de la session.
    expect(onFinalTranscript).toHaveBeenCalledTimes(1);
    expect(onFinalTranscript).toHaveBeenLastCalledWith('Appeler Paul à 10h');
    act(() => {
      result.current.stop();
      emit('result', { results: [{ transcript: 'puis acheter du pain à 17h' }], isFinal: true });
      emit('end');
      emit('end');
    });
    // Second segment : livré aussi, sans double livraison au « end ».
    expect(onFinalTranscript).toHaveBeenCalledTimes(2);
    expect(onFinalTranscript).toHaveBeenLastCalledWith(
      'Appeler Paul à 10h puis acheter du pain à 17h',
    );
  });

  it('livre la transcription partielle si le moteur ne finalise jamais', async () => {
    const onFinalTranscript = jest.fn();
    const { result } = renderHook(() => useVoiceInput({ onFinalTranscript }));
    await act(async () => { await result.current.start(); });
    act(() => {
      // Mode continu : uniquement des résultats intermédiaires…
      emit('result', { results: [{ transcript: 'Acheter du lait demain matin' }], isFinal: false });
      emit('end');
    });
    // … et pourtant l'aperçu est livré : sans ce repli, le bouton « Créer »
    // n'apparaîtrait jamais sur ces téléphones.
    expect(onFinalTranscript).toHaveBeenCalledTimes(1);
    expect(onFinalTranscript).toHaveBeenCalledWith('Acheter du lait demain matin');
  });

  it('ne transmet rien si aucune phrase finale n\u2019a été reçue', async () => {
    const onFinalTranscript = jest.fn();
    const { result } = renderHook(() => useVoiceInput({ onFinalTranscript }));

    await act(async () => {
      await result.current.start();
    });
    act(() => {
      result.current.stop();
    });

    expect(onFinalTranscript).not.toHaveBeenCalled();
  });

  it('signale une permission refusée sans démarrer l\u2019écoute', async () => {
    (ExpoSpeechRecognitionModule.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
    });

    const { result } = renderHook(() => useVoiceInput());
    await act(async () => {
      await result.current.start();
    });

    expect(result.current.error).toBe('denied');
    expect(ExpoSpeechRecognitionModule.start).not.toHaveBeenCalled();
  });

  it('signale une erreur de reconnaissance, sauf l\u2019absence de parole', async () => {
    const { result } = renderHook(() => useVoiceInput());

    await act(async () => {
      await result.current.start();
    });
    act(() => {
      emit('error', { error: 'network', message: 'offline' });
    });
    await waitFor(() => expect(result.current.error).toBe('failed'));

    // « no-speech » n'est pas remonté à l'utilisateur.
    act(() => {
      emit('error', { error: 'no-speech', message: 'rien' });
    });
    expect(result.current.error).toBe('failed');
  });

  it('remet la transcription à zéro avec reset', async () => {
    const { result } = renderHook(() => useVoiceInput());

    await act(async () => {
      await result.current.start();
    });
    act(() => {
      emit('result', { results: [{ transcript: 'test', confidence: 1, segments: [] }], isFinal: true });
    });
    act(() => {
      result.current.reset();
    });

    expect(result.current.transcript).toBe('');
    expect(result.current.error).toBeNull();
  });
});
