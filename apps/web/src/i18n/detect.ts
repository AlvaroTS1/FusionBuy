import { DEFAULT_LOCALE, isLocale, type Locale } from "./locales";

/**
 * Detecção 100% local — só interpreta o header Accept-Language (servidor) ou
 * navigator.languages (cliente), nunca chama rede/IA. Primeira visita: casa
 * o idioma preferido do navegador contra os 6 suportados; sem match, PT.
 */
export function detectLocaleFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const candidates = header.split(",").map((part) => part.split(";")[0]?.trim().toLowerCase() ?? "");
  for (const candidate of candidates) {
    const base = candidate.split("-")[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}
