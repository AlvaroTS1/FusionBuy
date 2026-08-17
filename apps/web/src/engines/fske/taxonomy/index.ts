/**
 * FSKE · Taxonomy
 * Árvore hierárquica de categorias + casamento de termos por frase (frases
 * mais longas ganham de palavras soltas — "ar condicionado" antes de "ar").
 * Reaproveita só o normalizador puro (deaccentLower), não a lógica de
 * domínio de nenhum outro engine.
 */
import { deaccentLower } from "@/engines/query/normalize";
import { allPhraseKeys, categoryIdByTerm, getCategory } from "../knowledge";
import type { CategoryId, CategoryNode } from "../types";

export function normalizeText(text: string): string {
  return deaccentLower(text).replace(/\s+/g, " ").trim();
}

/** Casa uma chave (1+ palavras) por fronteira de palavra inteira. */
export function phrasePresent(normalized: string, key: string): boolean {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|\\s)${escaped}(\\s|$)`);
  return re.test(normalized);
}

/** Detecta a categoria mais específica cujo termo aparece no texto (frases longas primeiro). */
export function detectCategoryFromText(text: string): CategoryId | null {
  const normalized = normalizeText(text);
  for (const key of allPhraseKeys()) {
    const catId = categoryIdByTerm(key);
    if (catId && phrasePresent(normalized, key)) return catId;
  }
  return null;
}

/** Caminho da categoria até a raiz (ex.: ["smartphones","electronics"]). */
export function ancestryOf(categoryId: CategoryId): CategoryNode[] {
  const path: CategoryNode[] = [];
  let current = getCategory(categoryId);
  while (current) {
    path.push(current);
    current = current.parent ? getCategory(current.parent) : null;
  }
  return path;
}

/** Duas categorias são "a mesma ou uma ancestral da outra"? (ex.: notebook não é filho de tv, então false). */
export function isSameOrAncestor(a: CategoryId, b: CategoryId): boolean {
  if (a === b) return true;
  return ancestryOf(b).some((c) => c.id === a);
}
