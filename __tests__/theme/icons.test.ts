import { appIcons, tabIcons } from '@/theme/icons';

describe('theme/icons', () => {
  it('définit une icône active et une icône contour pour chaque onglet', () => {
    (Object.keys(tabIcons) as (keyof typeof tabIcons)[]).forEach((key) => {
      const icons = tabIcons[key];
      expect(icons.active).toBeTruthy();
      expect(icons.inactive).toBeTruthy();
      expect(icons.active).not.toBe(icons.inactive);
    });
  });

  it('utilise la variante pleine pour les onglets actifs, conformément aux exigences UX', () => {
    expect(tabIcons.today.active).toBe('today');
    expect(tabIcons.upcoming.active).toBe('calendar');
    expect(tabIcons.history.active).toBe('checkmark-done');
    expect(tabIcons.settings.active).toBe('settings');
  });

  it('expose toutes les icônes hors onglets comme des noms Ionicons valides', () => {
    (Object.keys(appIcons) as (keyof typeof appIcons)[]).forEach((key) => {
      expect(typeof appIcons[key]).toBe('string');
      expect(appIcons[key].length).toBeGreaterThan(0);
    });
  });
});
