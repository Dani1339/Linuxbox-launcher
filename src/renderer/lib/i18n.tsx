import {
  createContext,
  useContext,
  useMemo,
  type ReactNode
} from 'react';
import {
  localeFor,
  translate,
  type Language,
  type TranslationVars
} from '../../shared/i18n';

interface I18nValue {
  language: Language;
  locale: string;
  t: (source: string, vars?: TranslationVars) => string;
}

const I18nContext = createContext<I18nValue>({
  language: 'es',
  locale: 'es-ES',
  t: (source, vars) => translate('es', source, vars)
});

export function I18nProvider({
  language,
  children
}: {
  language: Language;
  children: ReactNode;
}) {
  const value = useMemo<I18nValue>(
    () => ({
      language,
      locale: localeFor(language),
      t: (source, vars) => translate(language, source, vars)
    }),
    [language]
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
