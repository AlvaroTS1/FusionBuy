/**
 * Intent Engine · Parser determinístico (Sprint 6)
 * Agora delega ao Intelligent Query Engine: tokenização real, word-boundaries,
 * normalização completa, sinônimos e extração de entidades. Zero substring inseguro.
 * Continua sendo o caminho SEM LLM (também é o fallback quando a LLM está off).
 */
import { parseQuery } from "@/engines/query/query-engine";
import { PurchaseIntentSchema, type PurchaseIntent } from "./types";

export function parseByRules(text: string): PurchaseIntent {
  const q = parseQuery(text);

  const attributes: Record<string, string> = {};
  if (q.color) attributes.cor = q.color;
  if (q.gender) attributes.genero = q.gender;
  if (q.sport) attributes.esporte = q.sport;
  if (q.model) attributes.modelo = q.model;

  return PurchaseIntentSchema.parse({
    rawText: text,
    keywords: q.tokens,
    category: q.category,
    brand: q.brand,
    priceMax: q.budgetMax,
    priceMin: q.budgetMin,
    attributes,
    goal: q.use,
    confidence: q.confidence,
    source: "rules",
    model: q.model,
    color: q.color,
    gender: q.gender,
    sport: q.sport,
    use: q.use,
    features: q.features,
    restrictions: q.restrictions,
  });
}
