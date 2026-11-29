"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  LOCALES,
  getLanguage,
  getServerLanguage,
  setLanguage,
  subscribeLanguage,
  translate,
  type Language,
  type TranslateFn,
  type TranslateParams,
  type TranslationKey,
} from "@/lib/i18n";

/** Применяет выбранный язык к <html> и следит за его изменением. */
export function I18nProvider({ children }: { children: React.ReactNode }) {
  const lang = useI18nLanguage();

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return children;
}

function useI18nLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getServerLanguage);
}

/**
 * Доступ к текущему языку и функции перевода.
 * Возвращает: lang — код языка, locale — локаль для Intl, setLang — переключение, t — перевод.
 */
export function useI18n(): {
  lang: Language;
  locale: string;
  setLang: (next: Language) => void;
  t: TranslateFn;
} {
  const lang = useI18nLanguage();

  const t = useCallback<TranslateFn>(
    (key: TranslationKey, params?: TranslateParams) => translate(lang, key, params),
    [lang],
  );

  const setLang = useCallback((next: Language) => setLanguage(next), []);

  return { lang, locale: LOCALES[lang], setLang, t };
}
