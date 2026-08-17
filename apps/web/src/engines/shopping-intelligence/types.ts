/**
 * Shopping Intelligence Engine™ · Contratos
 * Motor 100% novo e desacoplado — não importa nem depende de Query/Search/
 * Ranking/Decision/Link/Memory/Vision/Product Index/Connectors/Prisma/
 * Analytics. Só lê os tipos públicos de Product (estrutural) e compõe com o
 * Intent Clarification Engine (mesma família, mesmo padrão de composição).
 *
 * Princípio: toda saída deste motor tem que ser rastreável até um campo REAL
 * de Product/Offer, ou até uma resposta do próprio usuário. Nunca um número
 * estimado, nunca um selo sem critério objetivo por trás.
 */
import type { Product } from "@/engines/product-index/types";

/* --------------------------- Objetivo 2: Filtros humanos --------------------------- */

export interface SmartFilterOption {
  label: string;
  /** Fragmento que enriquece a consulta (mesma convenção do Intent Clarification Engine). */
  enrich: string;
}

export interface SmartFilterQuestion {
  key: "budget" | "delivery" | "condition" | "brand";
  prompt: string;
  options: SmartFilterOption[];
}

/* --------------------------- Objetivo 5: Selos de confiança --------------------------- */

export type TrustBadgeId = "best_pick" | "best_price" | "best_rating" | "trending" | "safe_purchase";

export interface TrustBadge {
  id: TrustBadgeId;
  emoji: string;
  label: string;
  /** Critério objetivo, em texto — sempre auditável (Objetivo 11). */
  criterion: string;
}

/* --------------------------- Objetivo 6: Detector de inconsistências --------------------------- */

export type InconsistencyReason =
  | "price_outlier_low" // preço muito abaixo da mediana do próprio conjunto
  | "missing_image" // sem imagem real (placeholder/vazio)
  | "broken_offer" // url de oferta ausente/inválida
  | "duplicate_listing" // mesmo título+preço sob ids diferentes
  | "no_valid_offer"; // sem nenhuma oferta com preço válido

export interface InconsistencyFlag {
  reason: InconsistencyReason;
  detail: string;
}

/* --------------------------- Objetivo 3/10: Confiança e qualidade --------------------------- */

export interface TrustChecklistItem {
  label: string;
  met: boolean;
}

/* --------------------------- Objetivo 4: Painel de auditoria --------------------------- */

export interface RecommendationAudit {
  found: number; // candidatos que a busca retornou, ANTES do filtro de inconsistência (real)
  duplicates: number; // sempre 0 hoje — Search Engine já deduplica por id antes de chegar aqui
  excludedInconsistent: number; // Objetivo 6: descartados por preço/imagem/link/duplicata suspeitos (real)
  discarded: number; // decision.eliminated.total (real, sobre o conjunto já sem inconsistentes)
  unavailable: number; // dentro dos candidatos válidos, quantos não têm nenhuma oferta em estoque (real)
  analyzed: number; // decision.considered (real)
  compared: number; // == analyzed (todos os sobreviventes são comparados entre si na decisão)
  selected: number; // quantos produtos distintos viraram destaque (main/economic/premium)
}

/* --------------------------- Objetivo 9: Métricas de performance --------------------------- */

export interface PerformanceTimings {
  intentMs: number | null;
  searchMs: number | null;
  rankMs: number | null;
  decisionMs: number | null;
  totalMs: number;
}

export interface MarketplaceSummary {
  winner: string | null; // conector da recomendação principal (real: main.product.offers[0].connector)
}

/* --------------------------- Objetivo 12: Enriquecimento via OpenAI --------------------------- */

export interface StructuredEnrichment {
  keywords: string[];
  category: string | null;
  brand: string | null;
  priceMax: number | null;
  goal: string | null;
}

export type { Product };
