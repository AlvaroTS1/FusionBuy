/**
 * FSKE · Aliases
 * Resolve sinônimos ("TV"/"Televisão"/"Smart TV", "SSD"/"NVMe"/"M.2",
 * "Galaxy"/"Samsung Galaxy"/"Celular Galaxy") para a MESMA entidade —
 * uma categoria ou uma família, dependendo do que o alias representa.
 */
import { allPhraseKeys, resolveAlias } from "../knowledge";
import { normalizeText, phrasePresent } from "../taxonomy";

export interface AliasMatch {
  term: string;
  resolvesTo: string; // category id ou family id
}

/** Encontra o primeiro alias (frase mais longa primeiro) presente no texto. */
export function findAlias(text: string): AliasMatch | null {
  const normalized = normalizeText(text);
  for (const key of allPhraseKeys()) {
    const target = resolveAlias(key);
    if (target && phrasePresent(normalized, key)) return { term: key, resolvesTo: target };
  }
  return null;
}

/** Todos os aliases presentes no texto (não só o primeiro) — para o array `aliases[]` da saída. */
export function findAllAliases(text: string): string[] {
  const normalized = normalizeText(text);
  const out: string[] = [];
  for (const key of allPhraseKeys()) {
    if (resolveAlias(key) && phrasePresent(normalized, key)) out.push(key);
  }
  return out;
}
