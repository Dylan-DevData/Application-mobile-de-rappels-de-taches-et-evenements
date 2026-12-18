import { resolveColorScheme } from '@/theme/useAppTheme';
import { darkTheme, lightTheme } from '@/theme/colors';

describe('theme/useAppTheme', () => {
  describe('resolveColorScheme', () => {
    it("suit le système quand la préférence est 'system'", () => {
      expect(resolveColorScheme('system', 'dark')).toBe('dark');
      expect(resolveColorScheme('system', 'light')).toBe('light');
      expect(resolveColorScheme('system', null)).toBe('light');
      expect(resolveColorScheme('system', undefined)).toBe('light');
    });

    it('la préférence explicite gagne sur le système', () => {
      expect(resolveColorScheme('light', 'dark')).toBe('light');
      expect(resolveColorScheme('dark', 'light')).toBe('dark');
    });
  });

  describe('palettes', () => {
    it('clair et sombre définissent les mêmes clés', () => {
      expect(Object.keys(lightTheme).sort()).toEqual(Object.keys(darkTheme).sort());
    });

    it('garantit un contraste suffisant du texte sur le fond (valeurs distinctes)', () => {
      expect(lightTheme.text).not.toBe(lightTheme.background);
      expect(darkTheme.text).not.toBe(darkTheme.background);
      expect(darkTheme.textMuted).not.toBe(darkTheme.background);
      expect(lightTheme.textMuted).not.toBe(lightTheme.background);
    });
  });
});
