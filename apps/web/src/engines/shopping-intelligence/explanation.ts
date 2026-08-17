/**
 * Shopping Intelligence Engine™ · Sistema de explicação (Objetivos 3 e 7)
 * Transforma dados JÁ REAIS (evidence/justification do Decision Engine,
 * eliminated.reasons) em uma explicação legível — nunca frases genéricas
 * tipo "produto recomendado pela IA". Não inventa nenhum fato novo.
 */
import { bestPrice, type Product } from "@/engines/product-index/types";
import type { DecisionPick, DecisionResult } from "@/engines/decision/types";
import type { PurchaseIntent } from "@/engines/intent/types";
import type { TrustChecklistItem } from "./types";

const HIGH_RATING_THRESHOLD = 4.0;

/** Objetivo 3 — checklist objetivo (nunca "recomendado pela IA" genérico). */
export function buildTrustChecklist(product: Product, candidates: Product[], intent: PurchaseIntent): TrustChecklistItem[] {
  const price = bestPrice(product);
  const pricedCandidates = candidates.filter((p) => Number.isFinite(bestPrice(p)));
  const isLowestPrice = pricedCandidates.length > 0 && price === Math.min(...pricedCandidates.map(bestPrice));

  const matchesCategory = !intent.category || product.category.name === intent.category;
  const matchesBrand = !intent.brand || product.brand.name.toLowerCase() === intent.brand.toLowerCase();

  const items: TrustChecklistItem[] = [
    { label: "Melhor preço entre os produtos analisados", met: isLowestPrice },
    { label: `Boa avaliação (nota ${product.rating.toFixed(1)})`, met: product.rating >= HIGH_RATING_THRESHOLD && product.ratingCount > 0 },
    { label: "Estoque disponível", met: product.offers.some((o) => o.inStock) },
    { label: "Compatível com sua pesquisa (categoria/marca)", met: matchesCategory && matchesBrand },
  ];
  // Nota: "Entrega rápida" NÃO entra aqui de propósito — o Product Index não
  // tem nenhum campo real de prazo de entrega hoje. Adicionar esse item
  // seria inventar um critério, o que a própria Sprint proíbe.
  return items;
}

export interface ComparisonExplanation {
  won: { justification: string; evidence: string[] };
  lostTo: Array<{ reason: string; count: number; examples: string[] }>;
}

/** Objetivo 7 — por que este pick venceu, e quem perdeu (dados reais do Decision Engine). */
export function explainComparison(pick: DecisionPick, decision: DecisionResult): ComparisonExplanation {
  return {
    won: { justification: pick.justification, evidence: pick.evidence },
    lostTo: decision.eliminated.reasons.map((r) => ({ reason: r.reason, count: r.count, examples: r.examples })),
  };
}
