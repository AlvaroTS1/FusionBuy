/**
 * FSKE · Knowledge (carregador)
 * Carrega os JSONs uma única vez (import estático — bundlado, zero I/O em
 * runtime) e monta estruturas em memória (Map/Set) para lookup O(1). Nenhum
 * módulo do FSKE lê os JSONs diretamente — todos passam por aqui.
 */
import categoriesJson from "./categories.json";
import brandsJson from "./brands.json";
import familiesJson from "./families.json";
import aliasesJson from "./aliases.json";
import negativeRelationsJson from "./negative-relations.json";
import type { BrandNode, CategoryNode, FamilyNode } from "../types";

const categories = new Map<string, CategoryNode>(
  Object.entries(categoriesJson).map(([id, v]) => [id, { id, ...(v as Omit<CategoryNode, "id">) }]),
);

const brands = new Map<string, BrandNode>(
  Object.entries(brandsJson).map(([id, v]) => [id, { id, ...(v as Omit<BrandNode, "id">) }]),
);

const families = new Map<string, FamilyNode>(
  Object.entries(familiesJson).map(([id, v]) => [id, { id, ...(v as Omit<FamilyNode, "id">) }]),
);

const aliases = new Map<string, string>(Object.entries(aliasesJson as Record<string, string>));

const negativeRelations = new Map<string, string[]>(Object.entries(negativeRelationsJson as Record<string, string[]>));

/** Termo -> categoria, indexado uma vez a partir de categories.json (para busca por termo). */
const categoryTermIndex = new Map<string, string>();
for (const cat of categories.values()) {
  for (const term of cat.terms) categoryTermIndex.set(term, cat.id);
}

/** Termo -> família, indexado a partir de families.json (termos da família, não das linhas). */
const familyTermIndex = new Map<string, string>();
for (const fam of families.values()) {
  for (const term of fam.terms) familyTermIndex.set(term, fam.id);
}

export function getCategory(id: string): CategoryNode | null {
  return categories.get(id) ?? null;
}

export function getBrand(id: string): BrandNode | null {
  return brands.get(id) ?? null;
}

export function getFamily(id: string): FamilyNode | null {
  return families.get(id) ?? null;
}

export function allCategories(): CategoryNode[] {
  return Array.from(categories.values());
}

export function allBrands(): BrandNode[] {
  return Array.from(brands.values());
}

export function allFamilies(): FamilyNode[] {
  return Array.from(families.values());
}

export function resolveAlias(term: string): string | null {
  return aliases.get(term) ?? null;
}

export function categoryIdByTerm(term: string): string | null {
  return categoryTermIndex.get(term) ?? null;
}

export function familyIdByTerm(term: string): string | null {
  return familyTermIndex.get(term) ?? null;
}

export function negativeRelationsOf(categoryId: string): string[] {
  return negativeRelations.get(categoryId) ?? [];
}

/** Termos brutos de uma categoria (ex.: "climatization" -> ["ar condicionado","split",...]) — usados como dicas de busca (SQL boost), nunca como regra de exclusão. */
export function categoryTerms(categoryId: string): string[] {
  return categories.get(categoryId)?.terms ?? [];
}

/** Todas as chaves multi-palavra conhecidas (aliases + termos de categoria/família), da mais longa pra mais curta — usado para casar frases antes de palavras soltas. */
let allPhraseKeysCache: string[] | null = null;
export function allPhraseKeys(): string[] {
  if (allPhraseKeysCache) return allPhraseKeysCache;
  const keys = new Set<string>();
  for (const k of aliases.keys()) keys.add(k);
  for (const k of categoryTermIndex.keys()) keys.add(k);
  for (const k of familyTermIndex.keys()) keys.add(k);
  allPhraseKeysCache = Array.from(keys).sort((a, b) => b.length - a.length);
  return allPhraseKeysCache;
}
