import {
  translate,
  type Language,
  type TranslationVars
} from '../shared/i18n.js';

let current: Language = 'es';

export function setMainLanguage(language: Language): void {
  current = language;
}

export function mainLanguage(): Language {
  return current;
}

/** Translate main-process messages with the language selected in Settings. */
export function t(source: string, vars?: TranslationVars): string {
  return translate(current, source, vars);
}
