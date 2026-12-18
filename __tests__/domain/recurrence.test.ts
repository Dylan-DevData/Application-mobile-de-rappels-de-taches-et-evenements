import { nextOccurrence } from '@/domain/recurrence';

/** Raccourci : epoch ms d'une date locale en 2024. */
function ms(month: number, day: number, hour: number, minute = 0): number {
  return new Date(2024, month - 1, day, hour, minute, 0, 0).getTime();
}

describe('domain/recurrence', () => {
  it('renvoie null pour un rappel unique', () => {
    expect(nextOccurrence({ recurrence: 'none', weekday: null, dueAt: ms(1, 15, 8) }, ms(1, 15, 10))).toBeNull();
  });

  it("renvoie l'échéance telle quelle si elle est encore future", () => {
    expect(
      nextOccurrence({ recurrence: 'daily', weekday: null, dueAt: ms(1, 10, 8) }, ms(1, 9, 7)),
    ).toBe(ms(1, 10, 8));
  });

  describe('daily', () => {
    it('avance d’un jour, même heure', () => {
      expect(
        nextOccurrence({ recurrence: 'daily', weekday: null, dueAt: ms(1, 1, 8) }, ms(1, 1, 9)),
      ).toBe(ms(1, 2, 8));
    });

    it('rattrape les occurrences manquées et reste strictement future', () => {
      expect(
        nextOccurrence({ recurrence: 'daily', weekday: null, dueAt: ms(1, 1, 8) }, ms(1, 4, 10)),
      ).toBe(ms(1, 5, 8));
    });

    it('passe le mois', () => {
      expect(
        nextOccurrence({ recurrence: 'daily', weekday: null, dueAt: ms(1, 31, 8) }, ms(1, 31, 9)),
      ).toBe(ms(2, 1, 8));
    });
  });

  describe('weekly', () => {
    it('avance à la même semaine suivante, même heure', () => {
      // 15 janvier 2024 est un lundi ; 8h est déjà passé à 10h.
      expect(
        nextOccurrence({ recurrence: 'weekly', weekday: 2, dueAt: ms(1, 15, 8) }, ms(1, 15, 10)),
      ).toBe(ms(1, 22, 8));
    });

    it('traverse un changement de mois', () => {
      // 29 janvier 2024 est un lundi.
      expect(
        nextOccurrence({ recurrence: 'weekly', weekday: 2, dueAt: ms(1, 29, 9) }, ms(1, 29, 10)),
      ).toBe(ms(2, 5, 9));
    });

    it('gère le dimanche (convention Expo : 1 = dimanche)', () => {
      // 21 janvier 2024 est un dimanche.
      expect(
        nextOccurrence({ recurrence: 'weekly', weekday: 1, dueAt: ms(1, 21, 9) }, ms(1, 21, 10)),
      ).toBe(ms(1, 28, 9));
    });

    it("utilise le jour de l'ancienne occurrence si weekday est null", () => {
      expect(
        nextOccurrence({ recurrence: 'weekly', weekday: null, dueAt: ms(1, 15, 9) }, ms(1, 15, 10)),
      ).toBe(ms(1, 22, 9));
    });

    it('saute directement à la bonne semaine si plusieurs ont été manquées', () => {
      expect(
        nextOccurrence({ recurrence: 'weekly', weekday: 2, dueAt: ms(1, 1, 8) }, ms(1, 15, 10)),
      ).toBe(ms(1, 22, 8));
    });
  });

  describe('monthly', () => {
    it('avance d’un mois, même jour et même heure', () => {
      expect(
        nextOccurrence({ recurrence: 'monthly', weekday: null, dueAt: ms(1, 15, 9) }, ms(1, 15, 10)),
      ).toBe(ms(2, 15, 9));
    });

    it('borne le 31 au dernier jour de février en année bissextile', () => {
      // 2024 est bissextile : le 31 janvier devient le 29 février.
      expect(
        nextOccurrence({ recurrence: 'monthly', weekday: null, dueAt: ms(1, 31, 9) }, ms(1, 31, 10)),
      ).toBe(ms(2, 29, 9));
    });

    it('après un mois borné, la suite repart du jour borné', () => {
      // Le 31 d'origine n'est pas mémorisé : après le 29 février 2024, la
      // récurrence mensuelle continue le 29 de chaque mois.
      expect(
        nextOccurrence({ recurrence: 'monthly', weekday: null, dueAt: ms(2, 29, 9) }, ms(2, 29, 10)),
      ).toBe(ms(3, 29, 9));
    });

    it('borne au dernier jour des mois plus courts', () => {
      expect(
        nextOccurrence({ recurrence: 'monthly', weekday: null, dueAt: ms(3, 31, 9) }, ms(3, 31, 10)),
      ).toBe(ms(4, 30, 9));
    });

    it('traverse une année', () => {
      expect(
        nextOccurrence({ recurrence: 'monthly', weekday: null, dueAt: ms(12, 15, 9) }, ms(12, 15, 10)),
      ).toBe(new Date(2025, 0, 15, 9, 0, 0).getTime());
    });
  });
});
