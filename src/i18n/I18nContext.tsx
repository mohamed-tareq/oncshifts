import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { translate, type Lang, type StringKey } from './strings';

export interface I18nValue {
  lang: Lang;
  dir: 'ltr' | 'rtl';
  t: (key: StringKey) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const t = useCallback((key: StringKey) => translate(lang, key), [lang]);
  const value = useMemo<I18nValue>(
    () => ({ lang, dir: lang === 'ar' ? 'rtl' : 'ltr', t }),
    [lang, t]
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}
