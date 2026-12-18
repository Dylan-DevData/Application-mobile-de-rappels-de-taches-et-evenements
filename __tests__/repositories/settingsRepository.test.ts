import { createSettingsRepository } from '@/repositories/settingsRepository';
import { createTestDatabase } from '../helpers/testDb';

describe('repositories/settingsRepository', () => {
  let repo: ReturnType<typeof createSettingsRepository>;

  beforeEach(() => {
    repo = createSettingsRepository(createTestDatabase());
  });

  it('renvoie null pour un réglage absent', () => {
    expect(repo.get('prenom')).toBeNull();
  });

  it('définit puis relit un réglage', () => {
    repo.set('prenom', 'Dylan');
    expect(repo.get('prenom')).toBe('Dylan');
  });

  it('remplace la valeur existante', () => {
    repo.set('theme', 'system');
    repo.set('theme', 'dark');
    expect(repo.get('theme')).toBe('dark');
  });

  it('renvoie tous les réglages', () => {
    repo.set('prenom', 'Dylan');
    repo.set('civilite', 'monsieur');
    expect(repo.getAll()).toEqual({ prenom: 'Dylan', civilite: 'monsieur' });
  });

  it('définit plusieurs réglages en une transaction', () => {
    repo.setMany({ theme: 'light', heureReveil: '07:00' });
    expect(repo.get('theme')).toBe('light');
    expect(repo.get('heureReveil')).toBe('07:00');
  });

  it('supprime un réglage', () => {
    repo.set('theme', 'dark');
    repo.remove('theme');
    expect(repo.get('theme')).toBeNull();
  });
});
