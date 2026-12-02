/**
 * Intelligent Query Engine · Representação canônica (Sprint 6)
 * "Quero um notebook até três mil reais" ->
 *   { category:'Notebooks', tokens:['notebook'], budgetMax:3000, ... }
 * 100% determinístico. Preparado para futuras entradas (voz/OCR/imagem/AR):
 * qualquer canal só precisa entregar TEXTO a esta função.
 */
import { normalize } from "./normalize";
import { canonicalTokens, categoryFromTokens } from "./tokenizer";
import { extractBudget, stripBudgetText } from "./numbers";
import { extractEntities } from "./entities";
import { CATEGORY_OF } from "./lexicon";

export interface CanonicalQuery {
  rawText: string;
  normalized: string;
  tokens: string[];
  category: string | null;
  brand: string | null;
  model: string | null;
  budgetMax: number | null;
  budgetMin: number | null;
  color: string | null;
  gender: string | null;
  sport: string | null;
  use: string | null;
  features: string[];
  restrictions: string[];
  confidence: number;
}

export function parseQuery(rawText: string): CanonicalQuery {
  const normalized = normalize(rawText);
  // Orçamento é filtro de preço, não palavra do produto (ver stripBudgetText).
  const tokens = canonicalTokens(stripBudgetText(rawText));
  const budget = extractBudget(rawText);
  const entities = extractEntities(rawText);

  // Categoria: por token canônico; senão, pelo esporte/uso conhecido.
  const category = categoryFromTokens(tokens) ?? (entities.sport ? CATEGORY_OF[entities.sport] ?? null : null);

  // Confiança determinística: cresce com sinais estruturados extraídos.
  const signals = [category, entities.brand, budget.max ?? budget.min, entities.color, entities.gender, entities.use, entities.sport].filter(
    (v) => v != null && v !== "",
  ).length;
  const confidence = Math.min(0.4 + signals * 0.12 + Math.min(tokens.length, 4) * 0.05, 0.97);

  return {
    rawText,
    normalized,
    tokens,
    category,
    brand: entities.brand,
    model: entities.model,
    budgetMax: budget.max,
    budgetMin: budget.min,
    color: entities.color,
    gender: entities.gender,
    sport: entities.sport,
    use: entities.use,
    features: entities.features,
    restrictions: entities.restrictions,
    confidence,
  };
}
