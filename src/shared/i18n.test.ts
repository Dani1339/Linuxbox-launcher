import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  localeFor,
  normalizeLanguage,
  translate
} from './i18n';

describe('i18n', () => {
  it('normalizes stored and system locales', () => {
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('en-GB')).toBe('en');
    expect(normalizeLanguage('es-ES')).toBe('es');
    expect(normalizeLanguage('fr-FR')).toBeNull();
    expect(normalizeLanguage(undefined)).toBeNull();
    expect(DEFAULT_LANGUAGE).toBe('en');
  });

  it('translates UI strings and interpolates values', () => {
    expect(translate('en', 'Biblioteca')).toBe('Library');
    expect(translate('es', 'Biblioteca')).toBe('Biblioteca');
    expect(
      translate('en', 'Biblioteca actualizada: {count} juegos comprados.', {
        count: 18
      })
    ).toBe('Library refreshed: 18 purchased games.');
    expect(translate('en', 'Untranslated text')).toBe('Untranslated text');
  });

  it('uses the expected locale for formatting', () => {
    expect(localeFor('en')).toBe('en-US');
    expect(localeFor('es')).toBe('es-ES');
  });
});
