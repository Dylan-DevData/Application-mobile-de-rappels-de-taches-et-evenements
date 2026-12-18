import {
  buildAlarmMessage,
  buildGreeting,
  speakAlarmMessage,
  stopSpeaking,
} from '@/services/speechService';

import * as Speech from 'expo-speech';

/**
 * Tests du service de synthèse vocale : construction du message selon le
 * profil, vitesse bornée, callback de fin et arrêt de la lecture.
 */

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

describe('buildAlarmMessage', () => {
  it('construit « Monsieur Dylan, vous avez : … » avec civilité et prénom', () => {
    const message = buildAlarmMessage(
      { civility: 'monsieur', firstName: 'Dylan' },
      'appeler le fournisseur',
    );
    expect(message).toBe('Monsieur Dylan, vous avez : appeler le fournisseur');
  });

  it('construit « Madame … » avec la civilité madame', () => {
    const message = buildAlarmMessage(
      { civility: 'madame', firstName: 'Claire' },
      'sortir les poubelles',
    );
    expect(message).toBe('Madame Claire, vous avez : sortir les poubelles');
  });

  it('utilise la forme neutre sans civilité', () => {
    const message = buildAlarmMessage(
      { civility: 'none', firstName: 'Dylan' },
      'appeler maman',
    );
    expect(message).toBe('Vous avez : appeler maman');
  });

  it('utilise la forme neutre quand le prénom est vide ou d\u2019espaces', () => {
    const message = buildAlarmMessage(
      { civility: 'monsieur', firstName: '   ' },
      'appeler maman',
    );
    expect(message).toBe('Vous avez : appeler maman');
  });
});

describe('buildGreeting', () => {
  const HOURS = { wakeHour: 7, sleepHour: 22 };

  it('souhaite « Bonjour Monsieur Dylan » le jour avec civilité', () => {
    const message = buildGreeting(
      { civility: 'monsieur', firstName: 'Dylan' },
      HOURS,
      10,
    );
    expect(message).toBe('Bonjour Monsieur Dylan ! Voici vos rappels.');
  });

  it('dit « Bonsoir » entre le coucher et le réveil', () => {
    const message = buildGreeting(
      { civility: 'madame', firstName: 'Claire' },
      HOURS,
      23,
    );
    expect(message).toBe('Bonsoir Madame Claire ! Voici vos rappels.');
  });

  it('dit aussi « Bonsoir » avant le réveil (nuit)', () => {
    const message = buildGreeting(
      { civility: 'none', firstName: 'Dylan' },
      HOURS,
      5,
    );
    expect(message).toBe('Bonsoir Dylan ! Voici vos rappels.');
  });

  it('reste neutre sans prénom', () => {
    const message = buildGreeting({ civility: 'none', firstName: '' }, HOURS, 10);
    expect(message).toBe('Bonjour ! Voici vos rappels.');
  });
});

describe('speakAlarmMessage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lit le message en fr-FR à vitesse normale par défaut', () => {
    speakAlarmMessage('Bonjour');
    expect(Speech.speak).toHaveBeenCalledWith('Bonjour', {
      language: 'fr-FR',
      rate: 1,
      onDone: undefined,
    });
  });

  it('borne la vitesse entre 0.1 et 2', () => {
    speakAlarmMessage('Trop vite', { rate: 5 });
    expect(Speech.speak).toHaveBeenCalledWith(
      'Trop vite',
      expect.objectContaining({ rate: 2 }),
    );

    speakAlarmMessage('Trop lent', { rate: 0 });
    expect(Speech.speak).toHaveBeenCalledWith(
      'Trop lent',
      expect.objectContaining({ rate: 0.1 }),
    );
  });

  it('arrête la lecture précédente avant de parler', () => {
    speakAlarmMessage('Deuxième message');
    expect(Speech.stop).toHaveBeenCalled();
  });

  it('transmet le callback de fin de lecture', () => {
    const onDone = jest.fn();
    speakAlarmMessage('Message', { onDone });
    expect(Speech.speak).toHaveBeenCalledWith(
      'Message',
      expect.objectContaining({ onDone }),
    );
  });
});

describe('stopSpeaking', () => {
  it('arrête la lecture en cours', () => {
    stopSpeaking();
    expect(Speech.stop).toHaveBeenCalled();
  });
});
