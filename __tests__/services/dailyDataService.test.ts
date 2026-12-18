import { createTestDatabase } from '../helpers/testDb';
import { createDailyDataService, localDay, suggestSteps } from '@/services/dailyDataService';
import { buildExportPayload } from '@/services/exportService';
import { createSettingsRepository } from '@/repositories/settingsRepository';

describe('données quotidiennes', () => {
  it('enregistre, modifie et supprime une mémoire et l’inclut dans la sauvegarde', () => {
    const db = createTestDatabase();
    const service = createDailyDataService(db);
    const note = service.saveMemory('numéro client', 'dans le tiroir').memories[0]!;
    service.saveMemory('numéro client', 'dans le bureau', note.id);
    expect(createDailyDataService(db).read().memories).toEqual([{ ...note, detail: 'dans le bureau' }]);
    expect(buildExportPayload(db, 123).settings['assistant_daily_v1']).toContain('dans le bureau');
    expect(service.removeMemory(note.id).memories).toEqual([]);
  });

  it('ne compte une habitude qu’une fois par jour et permet d’annuler', () => {
    const service = createDailyDataService(createTestDatabase());
    const habit = service.addHabit('Lire').habits[0]!;
    expect(service.toggleHabit(habit.id, '2026-12-18').habits[0]?.days).toEqual(['2026-12-18']);
    expect(service.toggleHabit(habit.id, '2026-12-18').habits[0]?.days).toEqual([]);
    expect(localDay(new Date(2026, 11, 18))).toBe('2026-12-18');
  });

  it('enregistre seulement les étapes confirmées et conserve leurs états', () => {
    const service = createDailyDataService(createTestDatabase());
    const project = service.addProject('Voyage', ['Documents', '', 'Bagages']).projects[0]!;
    expect(project.steps.map((step) => step.title)).toEqual(['Documents', 'Bagages']);
    expect(service.toggleStep(project.id, project.steps[0]!.id).projects[0]?.steps[0]?.done).toBe(true);
    expect(service.removeProject(project.id).projects).toEqual([]);
    expect(suggestSteps('Préparer mon voyage')).toContain('Vérifier les documents');
  });

  it('refuse de remplacer silencieusement des données illisibles', () => {
    const db = createTestDatabase();
    createSettingsRepository(db).set('assistant_daily_v1', '{invalid');
    expect(() => createDailyDataService(db).addHabit('Lire')).toThrow();
    expect(createSettingsRepository(db).get('assistant_daily_v1')).toBe('{invalid');
  });

  it('refuse une sauvegarde dont les lieux ou les habitudes sont mal formés', () => {
    const db = createTestDatabase();
    const repo = createSettingsRepository(db);
    const raw = JSON.stringify({ memories: [], habits: [{ id: 'h', title: 'Lire', days: 'invalid' }], projects: [], places: [] });
    repo.set('assistant_daily_v1', raw);
    expect(() => createDailyDataService(db).read()).toThrow(/illisibles/);
    expect(repo.get('assistant_daily_v1')).toBe(raw);
  });
  it('ne réserve un lieu qu’une fois et peut réactiver une alerte échouée', () => {
    const service = createDailyDataService(createTestDatabase());
    service.setPlaces([{ id: 'p', title: 'Marché', address: 'Douala', latitude: 4, longitude: 9, radius: 150, armed: true }]);
    expect(service.claimPlace('p')?.title).toBe('Marché');
    expect(service.claimPlace('p')).toBeNull();
    service.setPlaceArmed('p', true);
    expect(service.claimPlace('p')?.title).toBe('Marché');
  });
});
