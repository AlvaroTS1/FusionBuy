"use client";

/**
 * Internacionalização · Provider (fonte única de estado de idioma).
 *
 * O dicionário NUNCA cruza a fronteira servidor->cliente como prop: várias
 * chaves são funções (pluralização real), e React Server Components não
 * serializa funções em props (erro real de runtime, encontrado ao testar no
 * navegador — build e typecheck não pegam isso). O servidor (layout.tsx) só
 * manda o LOCALE (string simples); o cliente importa os 6 dicionários
 * estaticamente e escolhe o certo — tudo dentro do próprio bundle cliente,
 * nunca passado como prop, então funções nunca precisam ser serializadas.
 */
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { Dictionary } from "./dictionary-type";
import type { Locale } from "./locales";
import pt from "./dictionaries/pt";
import en from "./dictionaries/en";
import es from "./dictionaries/es";
import fr from "./dictionaries/fr";
import it from "./dictionaries/it";
import de from "./dictionaries/de";
import { setLocaleCookie } from "./storage";

const DICTS: Record<Locale, Dictionary> = { pt, en, es, fr, it, de };

interface I18nContextValue {
  locale: Locale;
  dict: Dictionary;
  setLocale: (next: Locale) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState(initialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleCookie(next);
    setLocaleState(next);
  }, []);

  const value = useMemo(() => ({ locale, dict: DICTS[locale], setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n deve ser usado dentro de I18nProvider");
  return ctx;
}

/** Atalho — a maioria dos componentes só precisa do dicionário. */
export function useT(): Dictionary {
  return useI18n().dict;
}
