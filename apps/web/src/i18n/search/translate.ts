/**
 * Fusion i18n Search Layer — camada ANTERIOR ao Query Engine existente.
 * Usuário escreve em qualquer idioma -> detecção local -> normalização
 * semântica -> Canonical Query (português, o idioma que o Query/Search/
 * Decision Engine já entendem) -> engines existentes, intocados.
 *
 * 100% local e determinístico (sem rede, sem IA): glossário de compras
 * curado por idioma (não é tradução genérica) + substituição por frase
 * (mais específica) e depois por palavra solta, sempre por token inteiro
 * (nunca substring — evita casar "car" dentro de "carro" etc.).
 */
import { normalize } from "@/engines/query/normalize";
import { SEARCH_DICTIONARIES, type TranslatableLocale } from "./dictionaries";
import type { SearchDictionary } from "./types";

const TRANSLATABLE_LOCALES = Object.keys(SEARCH_DICTIONARIES) as TranslatableLocale[];

function stem(word: string): string {
  if (/^\d+$/.test(word)) return word;
  return word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
}

function tokenize(text: string): string[] {
  const normalized = normalize(text);
  return normalized ? normalized.split(" ").map(stem) : [];
}

interface PhraseEntry {
  fromWords: string[];
  to: string;
}

function phraseEntriesOf(dict: SearchDictionary): PhraseEntry[] {
  return Object.entries(dict.phrases)
    .map(([from, to]) => ({ fromWords: tokenize(from), to }))
    .sort((a, b) => b.fromWords.length - a.fromWords.length); // frases mais longas primeiro
}

function applyPhrases(tokens: string[], entries: PhraseEntry[]): string[] {
  const out: string[] = [];
  let i = 0;
  outer: while (i < tokens.length) {
    for (const { fromWords, to } of entries) {
      const len = fromWords.length;
      if (len > 0 && i + len <= tokens.length && fromWords.every((w, k) => tokens[i + k] === w)) {
        out.push(...to.split(" "));
        i += len;
        continue outer;
      }
    }
    out.push(tokens[i]);
    i++;
  }
  return out;
}

function applyWords(tokens: string[], words: Record<string, string>): string[] {
  return tokens.map((t) => words[t] ?? t);
}

/** Quantos tokens da busca batem em glossário conhecido desse idioma. */
function countHits(tokens: string[], dict: SearchDictionary): number {
  const phraseWords = new Set(phraseEntriesOf(dict).flatMap((e) => e.fromWords));
  let hits = 0;
  for (const t of tokens) if (dict.words[t] || phraseWords.has(t)) hits++;
  return hits;
}

/** Detecção local por taxa de acerto no glossário — sem biblioteca de idiomas, sem rede. */
export function detectSourceLocale(text: string): TranslatableLocale | null {
  const tokens = tokenize(text);
  if (tokens.length === 0) return null;

  let best: { locale: TranslatableLocale; hits: number } | null = null;
  for (const locale of TRANSLATABLE_LOCALES) {
    const hits = countHits(tokens, SEARCH_DICTIONARIES[locale]);
    if (hits > 0 && (!best || hits > best.hits)) best = { locale, hits };
  }
  return best?.locale ?? null;
}

/**
 * Texto em qualquer um dos 6 idiomas -> Canonical Query em português.
 * Sem idioma estrangeiro detectado (já é português, ou marca/termo neutro
 * como "notebook dell"): devolve o texto original, sem alteração nenhuma.
 *
 * Salvaguarda: nomes de marca (nike, adidas...) aparecem nas CHAVES de
 * frase de vários idiomas ao mesmo tempo (ex.: "nike shoes" em EN, "nike
 * schuhe" em DE) — então uma busca só-de-marca pode "detectar" um idioma
 * por coincidência, sem nenhuma palavra realmente traduzível. Se a
 * substituição não mudou NADA de verdade, devolve o texto original intacto
 * (nunca reconstrói de tokens normalizados sem uma tradução real ter
 * ocorrido — preserva acentos/maiúsculas do que o usuário digitou).
 */
export function translateToCanonicalQuery(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;

  const source = detectSourceLocale(trimmed);
  if (!source) return trimmed;

  const dict = SEARCH_DICTIONARIES[source];
  const tokens = tokenize(trimmed);
  const afterPhrases = applyPhrases(tokens, phraseEntriesOf(dict));
  const translated = applyWords(afterPhrases, dict.words).join(" ");
  return translated === tokens.join(" ") ? trimmed : translated;
}
