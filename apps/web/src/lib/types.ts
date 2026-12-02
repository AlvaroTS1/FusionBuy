import type { AliExpressSearchMatch } from "@/engines/connectors/aliexpress-search";
import type { MercadoLivreSearchMatch } from "@/engines/connectors/mercadolivre-search";
// Tipos que a UI consome (espelham a resposta das APIs).
import type { Product } from "@/engines/product-index/types";
import type { PurchaseIntent } from "@/engines/intent/types";
import type { ConnectorStatus } from "@/engines/connectors/connector";
import type { DecisionResult } from "@/engines/decision/types";
import type { MarketplaceSummary, PerformanceTimings, RecommendationAudit } from "@/engines/shopping-intelligence";
import type { VisionAnalysis } from "@/engines/vision/analysis";
import type { AmazonSearchMatch } from "@/engines/connectors/amazon-search";
import type { RuleAdvisorResult } from "@/engines/advisor";
import type { DiscoveryPanel } from "@/engines/fske";

// resolvedPurchaseUrl (Sprint 14): URL de compra já resolvida pelo Link Engine
// (afiliada quando houver provider configurado, senão a original). Campo de
// apresentação — nunca faz parte do contrato de Product Index.
export type ResultProduct = Product & { _score?: number; _reason?: string; resolvedPurchaseUrl?: string | null };

export interface SearchResponse {
  correlationId: string;
  intent: PurchaseIntent;
  summary: string | null;
  usedLlm: boolean;
  connectors: ConnectorStatus[];
  results: ResultProduct[];
  // Shopping Intelligence Engine (Objetivo 9) — tempo real da chamada; discoverMs
  // é uma única medida (intent+search+rank ficam dentro do DiscoveryService,
  // que esta Sprint não altera, então não dá pra quebrar em sub-tempos aqui).
  timings?: { discoverMs: number; totalMs: number };
  // Sprint Vision — busca por foto e explicabilidade (Objetivos 3/13/17).
  vision?: VisionAnalysis | null;
  visionUnavailable?: boolean;
  visionBlockedReason?: "no_model" | "low_confidence" | "insufficient_detail" | null;
  visionMessage?: string | null;
  effectiveQuery?: string;
  qualityDiscarded?: Array<{ id: string; title: string; reason: string }>;
  // Operação Loja Oficial (Objetivo 8) — contagem por conector (found/shown).
  sources?: { found: Record<string, number>; shown: Record<string, number> };
  // Amazon Search Provider — ação comercial paralela, nunca um produto.
  amazonSearch?: AmazonSearchMatch | null;
  aliexpressSearch?: AliExpressSearchMatch | null;
  mercadolivreSearch?: MercadoLivreSearchMatch | null;
  /** Sem produto certo confirmado no topo → atalhos (ML, Amazon, AliExpress) antes da lista. */
  shortcutsFirst?: boolean;
  // Fusion Buy Advisor (plano gratuito) — cartões/checklist determinísticos.
  advisor?: RuleAdvisorResult | null;
  // Fusion Discovery Experience (FSKE) — painel de refinamento guiado (marca
  // -> família -> linha), ou null/ausente quando a busca já é específica.
  discoveryPanel?: DiscoveryPanel | null;
}

// Espelha a resposta de /api/decision.
export interface DecisionResponse {
  intent: PurchaseIntent;
  decision: DecisionResult;
  // Transparencia (Objetivos 4/5/6): os MESMOS candidatos que o Decision
  // Engine analisou — permite ao usuario ver de verdade o numero exibido em
  // "produtos analisados". Aditivo; ausente = UI simplesmente nao mostra o botao.
  analyzedProducts?: Product[];
  // Shopping Intelligence Engine (Objetivos 4/9) — painel de auditoria e
  // métricas de performance, ambos aditivos.
  audit?: RecommendationAudit;
  marketplace?: MarketplaceSummary;
  timings?: PerformanceTimings;
}
