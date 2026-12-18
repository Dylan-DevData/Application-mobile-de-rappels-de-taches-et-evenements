import {
  formatDueDate,
  formatHistoryDate,
  formatTime,
  isSameCalendarDay,
} from '@/utils/dates';

/**
 * Tests des formatages de dates avec un instant de référence fixe :
 * lundi 15 janvier 2024 à 10h00.
 */
const NOW = new Date(2024, 0, 15, 10, 0, 0, 0).getTime();

describe('formatTime', () => {
  it('formate l\u2019heure sur deux chiffres', () => {
    expect(formatTime(new Date(2024, 0, 15, 8, 5).getTime())).toBe('08:05');
    expect(formatTime(new Date(2024, 0, 15, 14, 30).getTime())).toBe('14:30');
  });
});

describe('formatDueDate', () => {
  it('écrit « Aujourd\u2019hui » pour le jour même', () => {
    expect(formatDueDate(new Date(2024, 0, 15, 8, 30).getTime(), NOW)).toBe(
      'Aujourd\u2019hui · 08:30',
    );
  });

  it('écrit « Demain » pour le lendemain', () => {
    expect(formatDueDate(new Date(2024, 0, 16, 14, 30).getTime(), NOW)).toBe('Demain · 14:30');
  });

  it('écrit le jour abrégé en français au-delà', () => {
    expect(formatDueDate(new Date(2024, 0, 18, 9, 0).getTime(), NOW)).toBe('jeu. 18 janv. · 09:00');
  });
});

describe('formatHistoryDate', () => {
  it('formate la date de complétion en toutes lettres', () => {
    expect(formatHistoryDate(new Date(2024, 0, 15, 10, 0).getTime())).toBe(
      '15 janvier 2024 à 10:00',
    );
  });
});

describe('isSameCalendarDay', () => {
  it('compare deux instants au jour près', () => {
    const morning = new Date(2024, 0, 15, 7, 0).getTime();
    const evening = new Date(2024, 0, 15, 22, 0).getTime();
    const nextDay = new Date(2024, 0, 16, 7, 0).getTime();

    expect(isSameCalendarDay(morning, evening)).toBe(true);
    expect(isSameCalendarDay(morning, nextDay)).toBe(false);
  });
});
