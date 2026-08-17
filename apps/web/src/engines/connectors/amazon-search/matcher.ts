import { normalize } from "@/engines/query/normalize";
import type { AmazonSearchEntry, AmazonSearchMatch } from "./types";
import { AMAZON_SEARCH_CATALOG } from "./catalog";

/**
 * Reaproveita a normalização do Query Engine (minúsculo/sem acento/só
 * alfanumérico) — leitura, nunca alteração dele. O casamento por PALAVRA
 * INTEIRA (não o tokenizer/canonicalTokens) é proposital: o tokenizer da
 * busca descarta dígitos puros (números viram orçamento, não termo), o que
 * faria "tv 55 polegadas" e "tv 50 polegadas" colidirem no mesmo conjunto de
 * tokens. Aqui os números precisam distinguir duas keywords reais.
 */
function stem(word: string): string {
  if (/^\d+$/.test(word)) return word;
  return word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
}

function wordsOf(text: string): string[] {
  const normalized = normalize(text);
  return normalized ? normalized.split(" ").map(stem) : [];
}

/** Só casa quando TODAS as palavras da keyword aparecem na busca — conservador
 * o bastante pra distinguir "tv 55 polegadas" de "tv 50 polegadas". */
function matchScore(entry: AmazonSearchEntry, queryWords: Set<string>): number {
  const entryWords = wordsOf(entry.keyword);
  if (entryWords.length === 0) return 0;
  for (const w of entryWords) if (!queryWords.has(w)) return 0;
  return entryWords.length;
}

/** Determinístico, sem IA. Em empate, a keyword mais específica (mais palavras) vence. */
export function matchAmazonSearch(text: string, catalog: AmazonSearchEntry[] = AMAZON_SEARCH_CATALOG): AmazonSearchMatch | null {
  const queryWords = new Set(wordsOf(text));
  if (queryWords.size === 0) return null;

  let best: { entry: AmazonSearchEntry; score: number } | null = null;
  for (const entry of catalog) {
    if (!entry.enabled) continue;
    const score = matchScore(entry, queryWords);
    if (score > 0 && (!best || score > best.score)) best = { entry, score };
  }
  return best ? { keyword: best.entry.keyword, affiliateUrl: best.entry.affiliateUrl } : null;
}
