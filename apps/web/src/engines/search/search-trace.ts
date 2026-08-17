/**
 * Search Trace (Reconstrução do Motor de Busca — Regra 14)
 * Observabilidade de diagnóstico: reformata o resultado real de
 * `DiscoveryService.discover()` numa estrutura por-estágio, para responder
 * "por que esse produto apareceu?" / "por que aquele desapareceu?" sem
 * precisar de uma nova investigação manual a cada vez.
 *
 * Não duplica lógica de busca — é um RESHAPE do que `discover()` já
 * calcula e já expõe (`sources`, `qualityDiscarded`, `results`). Aditivo,
 * zero risco: não altera nenhum comportamento de busca.
 *
 * Limite honesto: `sources.found` já é pós-merge-por-id (SearchEngine
 * deduplica ANTES de discovery-service computar isso) — não temos o número
 * "bruto antes de qualquer dedup" sem alterar SearchEngine. O campo
 * `deduplication` reflete isso explicitamente.
 */
import type { DiscoverInput, DiscoverResult } from "@/services/discovery-service";

export interface SearchTraceReport {
  query: string;
  effectiveQuery: string;
  intent: { keywords: string[]; category: string | null; brand: string | null };
  retrieval: { bySource: Record<string, number>; totalMerged: number };
  deduplication: { note: string; mergedBySourceCount: number };
  quality: {
    enteredQuality: number;
    accepted: number;
    rejected: number;
    rejectionReasons: Record<string, number>;
  };
  ranking: { finalCount: number; shownBySource: Record<string, number> };
  top20: Array<{ title: string; store: string; connector: string; priceBRL: number; score: number; reason: string }>;
  rejectedSample: Array<{ title: string; reason: string }>;
}

export interface Discoverer {
  discover(input: DiscoverInput): Promise<DiscoverResult>;
}

export async function traceSearch(service: Discoverer, input: DiscoverInput): Promise<SearchTraceReport> {
  const result = await service.discover(input);
  const totalMerged = Object.values(result.sources.found).reduce((a, b) => a + b, 0);
  const enteredQuality = result.results.length + result.qualityDiscarded.length;

  const rejectionReasons: Record<string, number> = {};
  for (const d of result.qualityDiscarded) rejectionReasons[d.reason] = (rejectionReasons[d.reason] ?? 0) + 1;

  return {
    query: input.text,
    effectiveQuery: result.effectiveQuery,
    intent: { keywords: result.intent.keywords, category: result.intent.category, brand: result.intent.brand },
    retrieval: { bySource: result.sources.found, totalMerged },
    deduplication: {
      note: "sources.found já é pós-merge-por-id (SearchEngine deduplica antes deste ponto) — não há contagem 'bruto antes de qualquer dedup' disponível sem alterar SearchEngine.",
      mergedBySourceCount: totalMerged,
    },
    quality: {
      enteredQuality,
      accepted: result.results.length,
      rejected: result.qualityDiscarded.length,
      rejectionReasons,
    },
    ranking: { finalCount: result.results.length, shownBySource: result.sources.shown },
    top20: result.results.slice(0, 20).map((r) => ({
      title: r.product.title,
      store: r.product.offers[0]?.store ?? "?",
      connector: r.product.offers[0]?.connector ?? "?",
      priceBRL: r.product.offers[0]?.priceBRL ?? 0,
      score: r.score,
      reason: r.reason,
    })),
    rejectedSample: result.qualityDiscarded.slice(0, 20).map((d) => ({ title: d.title, reason: d.reason })),
  };
}
