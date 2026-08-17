/**
 * Shopping Intelligence Engine™ · Gate de qualidade (Objetivo 10)
 * "Estou recomendando este produto porque..." — se essa frase não puder ser
 * completada com pelo menos um fato real, o produto não pode virar destaque.
 * Determinístico, sem IA.
 */
import type { DecisionPick } from "@/engines/decision/types";
import { detectInconsistencies, hasExclusionWorthyFlag } from "./consistency-detector";
import type { Product } from "@/engines/product-index/types";

export interface QualityVerdict {
  canHighlight: boolean;
  reason: string;
}

/**
 * Um pick só pode ser destaque se: (1) tem justificativa real e não-vazia
 * (o Decision Engine já garante isso hoje, mas validamos de novo aqui — é o
 * ponto da Sprint: nunca confiar, sempre verificar), (2) tem pelo menos uma
 * evidência real (preço/nota/procura), e (3) o produto não tem nenhuma
 * inconsistência EXCLUSION-WORTHY (Objetivo 6) — "missing_image" sozinho não
 * derruba o destaque (o catálogo seed usa imagem-placeholder de propósito).
 */
export function evaluateQuality(pick: DecisionPick, candidates: Product[]): QualityVerdict {
  if (!pick.justification || pick.justification.trim().length === 0) {
    return { canHighlight: false, reason: "sem justificativa objetiva" };
  }
  if (pick.evidence.length === 0) {
    return { canHighlight: false, reason: "sem nenhuma evidência real (preço/nota/procura)" };
  }
  if (hasExclusionWorthyFlag(pick.product, candidates)) {
    const flags = detectInconsistencies(pick.product, candidates);
    return { canHighlight: false, reason: `produto sinalizado como inconsistente: ${flags.map((f) => f.reason).join(", ")}` };
  }
  return { canHighlight: true, reason: "justificativa objetiva + evidência real + sem inconsistências" };
}
