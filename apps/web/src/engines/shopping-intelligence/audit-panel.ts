/**
 * Shopping Intelligence Engine™ · Painel "Como chegamos nessa recomendação?" (Objetivo 4)
 * Toda contagem aqui é derivada de dados JÁ retornados pela API — nunca uma
 * estimativa. Se um número não puder ser calculado com dado real, ele fica
 * de fora do painel em vez de ser inventado (mesmo princípio do Objetivo 11).
 */
import { type Product } from "@/engines/product-index/types";
import type { DecisionResult } from "@/engines/decision/types";
import type { RecommendationAudit } from "./types";

/**
 * @param rawFoundCount total retornado pela busca ANTES do filtro de inconsistência (Objetivo 6)
 * @param candidates conjunto já sem inconsistentes — o que o Decision Engine de fato analisou
 */
export function buildRecommendationAudit(decision: DecisionResult, candidates: Product[], rawFoundCount: number): RecommendationAudit {
  const unavailable = candidates.filter((p) => !p.offers.some((o) => o.inStock)).length;
  const selectedIds = new Set(
    [decision.main, decision.economic, decision.premium].filter((p): p is NonNullable<typeof p> => Boolean(p)).map((p) => p.product.id),
  );

  return {
    found: rawFoundCount,
    // Search Engine já deduplica por id antes de qualquer produto chegar aqui
    // (ver search-engine.ts: merge por Map<id>) — 0 é um fato arquitetural
    // verificável, não um valor chutado.
    duplicates: 0,
    excludedInconsistent: rawFoundCount - candidates.length,
    discarded: decision.eliminated.total,
    unavailable,
    analyzed: decision.considered,
    // Todo sobrevivente é comparado contra todos os outros na escolha de
    // melhor/custo-benefício/econômica/premium (decision-engine.ts ordena o
    // array `survivors` inteiro em cada critério) — nunca um subconjunto.
    compared: decision.considered,
    selected: selectedIds.size,
  };
}
