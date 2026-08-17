"use client";

import { useId } from "react";
import { useI18n } from "@/i18n/context";
import { SUPPORTED_LOCALES, LOCALE_LABEL, LOCALE_FLAG } from "@/i18n/locales";

/**
 * <select> nativo de propósito: teclado/leitor de tela funcionam sem
 * nenhuma ARIA extra — o mesmo padrão de acessibilidade já seguido no
 * resto da interface (Missão Polimento/Acessibilidade).
 */
export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { locale, dict, setLocale } = useI18n();
  const id = useId();

  return (
    <label htmlFor={id} className="flex items-center gap-1.5">
      <span className={compact ? "sr-only" : "text-sm muted"}>{dict.languageSelector.label}</span>
      <select
        id={id}
        value={locale}
        onChange={(e) => setLocale(e.target.value as (typeof SUPPORTED_LOCALES)[number])}
        className="btn-ghost min-h-[44px] rounded-xl bg-transparent px-3 py-2 text-sm"
      >
        {SUPPORTED_LOCALES.map((l) => (
          <option key={l} value={l}>
            {LOCALE_FLAG[l]} {LOCALE_LABEL[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
