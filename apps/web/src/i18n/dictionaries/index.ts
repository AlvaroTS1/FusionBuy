import type { Locale } from "../locales";
import type { Dictionary } from "../dictionary-type";

/**
 * Registro de import dinâmico — cada idioma vira seu próprio chunk. No
 * servidor (layout), só o idioma resolvido é importado; no cliente, um
 * idioma novo só é buscado quando o usuário troca no seletor (Objetivo
 * Performance: nunca carrega os 6 dicionários de uma vez).
 */
export const DICTIONARY_LOADERS: Record<Locale, () => Promise<{ default: Dictionary }>> = {
  pt: () => import("./pt"),
  en: () => import("./en"),
  es: () => import("./es"),
  fr: () => import("./fr"),
  it: () => import("./it"),
  de: () => import("./de"),
};

export async function loadDictionary(locale: Locale): Promise<Dictionary> {
  const mod = await DICTIONARY_LOADERS[locale]();
  return mod.default;
}
