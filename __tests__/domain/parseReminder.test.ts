import { parseReminder, type ParseOptions } from '@/domain/parseReminder';

/** Instant de référence fixe : lundi 15 janvier 2024, 10h00. */
const NOW = new Date(2024, 0, 15, 10, 0, 0);

const DEFAULT_OPTIONS: ParseOptions = {
  now: NOW,
  defaultHour: 9,
  defaultMinute: 0,
};

/** Raccourci : epoch ms d'une date locale en 2024. */
function ms(month: number, day: number, hour: number, minute = 0): number {
  return new Date(2024, month - 1, day, hour, minute, 0, 0).getTime();
}

function parse(text: string, overrides: Partial<ParseOptions> = {}) {
  return parseReminder(text, { ...DEFAULT_OPTIONS, ...overrides });
}

describe('domain/parseReminder', () => {
  describe("formules d'introduction", () => {
    it("retire « Rappelle-moi de » et laisse un rappel sans date", () => {
      const result = parse("Rappelle-moi d'appeler maman");
      expect(result.title).toBe('Appeler maman');
      expect(result.dueAt).toBeNull();
      expect(result.hasTime).toBe(false);
      expect(result.recurrence).toBe('none');
    });

    it("gère la variante sans trait d'union « rappelle moi de »", () => {
      expect(parse('rappelle moi de sortir les poubelles').title).toBe('Sortir les poubelles');
    });

    it("retire « N'oublie pas de »", () => {
      expect(parse("N'oublie pas d'acheter du pain").title).toBe('Acheter du pain');
    });

    it("retire « Il faut que je »", () => {
      expect(parse('Il faut que je téléphone à la banque').title).toBe('Téléphone à la banque');
    });

    it("retire « Je dois » et garde la date", () => {
      const result = parse('Je dois appeler le fournisseur demain à 9h');
      expect(result.title).toBe('Appeler le fournisseur');
      expect(result.dueAt).toBe(ms(1, 16, 9));
      expect(result.hasTime).toBe(true);
    });

    it("retire « Pense à »", () => {
      expect(parse("Pense à renouveler l'abonnement").title).toBe("Renouveler l'abonnement");
    });
  });

  describe('heures et dates relatives', () => {
    it('comprend « demain à 18h »', () => {
      const result = parse('Appeler maman demain à 18h');
      expect(result.dueAt).toBe(ms(1, 16, 18));
      expect(result.hasTime).toBe(true);
      expect(result.title).toBe('Appeler maman');
    });

    it('comprend « demain 14h30 »', () => {
      const result = parse("Réunion d'équipe demain 14h30");
      expect(result.dueAt).toBe(ms(1, 16, 14, 30));
      expect(result.title).toBe("Réunion d'équipe");
    });

    it('comprend « dans 2 heures »', () => {
      const result = parse('Pause café dans 2 heures');
      expect(result.dueAt).toBe(ms(1, 15, 12));
      expect(result.hasTime).toBe(true);
      expect(result.title).toBe('Pause café');
    });

    it('comprend « le 15 à 9h » (ce jour, heure passée : ira « En retard »)', () => {
      const result = parse('Rendez-vous chez le dentiste le 15 à 9h');
      expect(result.dueAt).toBe(ms(1, 15, 9));
      expect(result.hasTime).toBe(true);
      expect(result.title).toBe('Rendez-vous chez le dentiste');
    });

    it('comprend « le 20 à 15h » (jour futur du mois)', () => {
      const result = parse('Rencontrer Paul le 20 à 15h');
      expect(result.dueAt).toBe(ms(1, 20, 15));
      expect(result.title).toBe('Rencontrer Paul');
    });

    it("comprend une heure seule « à 20h » (aujourd'hui)", () => {
      const result = parse('Arroser les fleurs à 20h');
      expect(result.dueAt).toBe(ms(1, 15, 20));
      expect(result.hasTime).toBe(true);
    });

    it('ne devine aucune date quand il n’y en a pas', () => {
      const result = parse("Boire de l'eau");
      expect(result.dueAt).toBeNull();
      expect(result.hasTime).toBe(false);
      expect(result.title).toBe("Boire de l'eau");
    });
  });

  describe('jours de la semaine', () => {
    it('décale au lundi suivant quand le créneau est déjà passé', () => {
      const result = parse('Sortir les poubelles lundi à 8h');
      // Le lundi 15 à 8h est déjà passé à 10h : le lundi suivant est le 22.
      expect(result.dueAt).toBe(ms(1, 22, 8));
      expect(result.hasTime).toBe(true);
      expect(result.recurrence).toBe('none');
    });

    it('comprend « mardi à 11h »', () => {
      expect(parse('Appeler le comptable mardi à 11h').dueAt).toBe(ms(1, 16, 11));
    });

    it('comprend « samedi à 15h »', () => {
      expect(parse('Répéter la chorale samedi à 15h').dueAt).toBe(ms(1, 20, 15));
    });

    it('comprend « dimanche à 10h »', () => {
      expect(parse('Rendez-vous dimanche à 10h').dueAt).toBe(ms(1, 21, 10));
    });
  });

  describe('répétitions', () => {
    it('comprend « tous les jours » sans heure (première occurrence demain, heure par défaut)', () => {
      const result = parse('Tous les jours, arroser les plantes');
      expect(result.recurrence).toBe('daily');
      expect(result.weekday).toBeNull();
      expect(result.dueAt).toBe(ms(1, 16, 9));
      expect(result.hasTime).toBe(false);
      expect(result.title).toBe('Arroser les plantes');
    });

    it('comprend « chaque jour à 8h » (créneau déjà passé : première occurrence demain)', () => {
      const result = parse('Chaque jour, prendre ses vitamines à 8h');
      expect(result.recurrence).toBe('daily');
      expect(result.dueAt).toBe(ms(1, 16, 8));
      expect(result.hasTime).toBe(true);
    });

    it('comprend « chaque lundi » sans heure', () => {
      const result = parse('Chaque lundi, envoyer le rapport');
      expect(result.recurrence).toBe('weekly');
      expect(result.weekday).toBe(2);
      expect(result.dueAt).toBe(ms(1, 22, 9));
      expect(result.hasTime).toBe(false);
    });

    it('comprend « chaque lundi à 8h »', () => {
      const result = parse('Chaque lundi à 8h, envoyer le rapport');
      expect(result.recurrence).toBe('weekly');
      expect(result.weekday).toBe(2);
      expect(result.dueAt).toBe(ms(1, 22, 8));
      expect(result.hasTime).toBe(true);
      expect(result.title).toBe('Envoyer le rapport');
    });

    it('comprend « tous les lundis »', () => {
      const result = parse('Tous les lundis, faire le ménage');
      expect(result.recurrence).toBe('weekly');
      expect(result.weekday).toBe(2);
    });

    it('comprend « chaque samedi » (première occurrence ce samedi)', () => {
      const result = parse('Chaque samedi, promener le chien');
      expect(result.recurrence).toBe('weekly');
      expect(result.weekday).toBe(7);
      expect(result.dueAt).toBe(ms(1, 20, 9));
    });

    it('comprend « chaque mois » sans date (première occurrence le 15 du mois prochain)', () => {
      const result = parse("Chaque mois, payer l'abonnement");
      expect(result.recurrence).toBe('monthly');
      expect(result.dueAt).toBe(ms(2, 15, 9));
      expect(result.hasTime).toBe(false);
    });

    it('comprend « chaque mois le 5 à 10h »', () => {
      const result = parse('Chaque mois le 5 à 10h, mettre à jour le budget');
      expect(result.recurrence).toBe('monthly');
      expect(result.dueAt).toBe(ms(2, 5, 10));
      expect(result.title).toBe('Mettre à jour le budget');
    });
  });

  describe('cas sans heure (heure par défaut)', () => {
    it('applique l’heure par défaut à « demain »', () => {
      const result = parse('Appeler maman demain');
      expect(result.dueAt).toBe(ms(1, 16, 9));
      expect(result.hasTime).toBe(false);
    });

    it('applique l’heure par défaut à « jeudi »', () => {
      const result = parse('Réunion jeudi');
      expect(result.dueAt).toBe(ms(1, 18, 9));
      expect(result.hasTime).toBe(false);
      expect(result.title).toBe('Réunion');
    });

    it('applique l’heure par défaut à « le 20 »', () => {
      const result = parse('Payer le loyer le 20');
      expect(result.dueAt).toBe(ms(1, 20, 9));
      expect(result.hasTime).toBe(false);
    });

    it('utilise l’heure par défaut fournie en option', () => {
      const result = parse('Appeler maman demain', { defaultHour: 14, defaultMinute: 30 });
      expect(result.dueAt).toBe(ms(1, 16, 14, 30));
    });
  });

  describe('priorité', () => {
    it('détecte « urgent » et le retire du titre', () => {
      const result = parse('Rappelle-moi d’appeler le garage, urgent, demain 8h');
      expect(result.title).toBe('Appeler le garage');
      expect(result.priority).toBe('high');
      expect(result.dueAt).toBe(ms(1, 16, 8));
    });

    it('détecte « importante »', () => {
      const result = parse('Réunion importante demain 9h');
      expect(result.priority).toBe('high');
      expect(result.title).toBe('Réunion');
      expect(result.dueAt).toBe(ms(1, 16, 9));
    });

    it('laisse la priorité normale par défaut', () => {
      expect(parse('Appeler maman demain à 18h').priority).toBe('normal');
    });
  });

  describe('cas ambigus et limites', () => {
    it('gère une chaîne vide', () => {
      const result = parse('');
      expect(result.title).toBe('');
      expect(result.dueAt).toBeNull();
    });

    it('gère une chaîne d’espaces', () => {
      const result = parse('    ');
      expect(result.title).toBe('');
      expect(result.dueAt).toBeNull();
    });

    it('gère une phrase sans contenu après les formules', () => {
      const result = parse('Rappelle-moi');
      expect(result.title).toBe('');
      expect(result.dueAt).toBeNull();
    });

    it('nettoie les espaces multiples et met une majuscule', () => {
      expect(parse('rappelle-moi de    sortir   les poubelles').title).toBe(
        'Sortir les poubelles',
      );
    });

    it('gère « Réveil » sans aucun indice de date', () => {
      const result = parse('Réveil');
      expect(result.title).toBe('Réveil');
      expect(result.dueAt).toBeNull();
    });

    it('comprend « dans 2 heures » seul', () => {
      expect(parse('Dans 2 heures').dueAt).toBe(ms(1, 15, 12));
    });

    it('gère « rappelle-moi de rénover l’abonnement chaque mois »', () => {
      const result = parse('Rappelle-moi de rénover l’abonnement chaque mois');
      expect(result.title).toBe("Rénover l'abonnement");
      expect(result.recurrence).toBe('monthly');
      expect(result.dueAt).toBe(ms(2, 15, 9));
    });
  });
});
