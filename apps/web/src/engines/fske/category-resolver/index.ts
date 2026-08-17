/**
 * FSKE · Category Resolver
 * Orquestra taxonomy + aliases + brands + families num único FskeResult.
 * Não contém regra de domínio própria — só decide a ORDEM em que os outros
 * módulos são consultados (mesmo espírito do DiscoveryService: conhece o
 * fluxo, não a regra).
 */
import { negativeRelationsOf } from "../knowledge";
import { detectCategoryFromText } from "../taxonomy";
import { findAlias, findAllAliases } from "../aliases";
import { detectBrand } from "../brands";
import { detectFamily, detectFamilyByBrandLine, detectLine, familyBrandOf, familyCategoryOf } from "../families";
import { getCategory } from "../knowledge";
import type { CategoryId, DetectedLine, FskeResult } from "../types";

function resolveFamilyCategory(familyId: string, text: string): CategoryId | null {
  const cat = familyCategoryOf(familyId);
  if (!cat) return null;
  if (typeof cat === "string") return cat;
  // Família com várias categorias possíveis (ex.: Linha Branca): usa o
  // detector de termos pra desambiguar entre as opções da própria família.
  const fromText = detectCategoryFromText(text);
  if (fromText && cat.includes(fromText)) return fromText;
  return cat[0] ?? null;
}

export function resolveShoppingKnowledge(text: string): FskeResult {
  const aliasMatch = findAlias(text);
  const aliases = findAllAliases(text);
  // Marca é independente de família — precisa vir primeiro pra alimentar o
  // fallback marca+linha (ex.: "Samsung S25", sem a palavra "Galaxy").
  const textBrand = detectBrand(text);

  // Termo de família direto primeiro (já ordenado por frase mais longa —
  // "galaxy buds" ganha de "galaxy" sozinho). Alias só entra como reserva,
  // pra frases que NÃO são termo de família mas apontam pra uma (ex.:
  // "samsung galaxy"/"celular galaxy" não estão em families.json, só em
  // aliases.json).
  const aliasIsFamily = aliasMatch && getCategory(aliasMatch.resolvesTo) === null;
  const byLineFallback = textBrand ? detectFamilyByBrandLine(text, textBrand) : null;
  const family = detectFamily(text) ?? (aliasIsFamily ? aliasMatch!.resolvesTo : null) ?? byLineFallback?.family ?? null;

  const category = family ? resolveFamilyCategory(family, text) : (aliasMatch && getCategory(aliasMatch.resolvesTo) ? aliasMatch.resolvesTo : detectCategoryFromText(text));

  // Marca: texto explícito ganha; senão herda da família resolvida (ex.: só
  // "Galaxy" não cita "Samsung", mas a família já entrega a marca).
  const brand = textBrand ?? (family ? familyBrandOf(family) : null);

  const line: DetectedLine | null = byLineFallback ?? (family ? detectLine(text, family) : null);

  const semanticBoost: CategoryId[] = category ? [category] : [];
  const semanticDownrank: CategoryId[] = category ? negativeRelationsOf(category) : [];

  let confidence = 0;
  if (family && line) confidence = 95;
  else if (family) confidence = 80;
  else if (category && brand) confidence = 65;
  else if (category) confidence = 45;
  else if (brand) confidence = 30;

  return {
    rawText: text,
    category,
    family,
    line: line?.line ?? null,
    brand,
    aliases,
    semanticBoost,
    semanticDownrank,
    confidence,
  };
}
