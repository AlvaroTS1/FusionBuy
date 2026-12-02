/**
 * Metadados de FONTE por conector (Expansão Multi-fonte, 01/12/2026).
 *
 * Cada fonte declara: de onde vêm os produtos, região, frequência de
 * atualização e se o clique gera comissão (e por qual programa/identificador).
 * Fonte única de verdade para auditoria e para a página de status — NUNCA
 * entra no ranking: "monetized" não dá ponto a ninguém (o consumidor recebe o
 * melhor produto, não o que paga mais). A única regra de ordem ligada à
 * origem é a de importados (lib/import-demotion.ts), que é sobre custo real
 * para o consumidor (frete/imposto), não sobre comissão.
 */
export type SourceOrigin =
  | "affiliate_feed" // feed de produtos de rede de afiliados, sincronizado no banco (Awin)
  | "affiliate_api" // API oficial do programa de afiliados, consultada na busca (Shopee Afiliados)
  | "marketplace_api" // API do marketplace, sem programa de afiliado acoplado (eBay, Mercado Livre)
  | "search_link" // só um link de busca afiliado, nunca produto (Amazon)
  | "demo"; // catálogo de demonstração

export type Freshness = "realtime" | "daily_feed" | "static";

export interface SourceInfo {
  origin: SourceOrigin;
  region: "BR" | "INT";
  freshness: Freshness;
  /** O clique gera comissão rastreada? */
  monetized: boolean;
  /** Programa e identificador de rastreamento (nunca credencial). */
  program: string | null;
}

export const SOURCE_INFO: Record<string, SourceInfo> = {
  "awin-feed": { origin: "affiliate_feed", region: "BR", freshness: "daily_feed", monetized: true, program: "Awin (aw_deep_link do feed, com o ID de publisher)" },
  awin: { origin: "affiliate_feed", region: "BR", freshness: "daily_feed", monetized: true, program: "Awin" },
  "shopee-affiliate": { origin: "affiliate_api", region: "BR", freshness: "realtime", monetized: true, program: "Shopee Afiliados (offerLink / generateShortLink com subIds)" },
  ebay: { origin: "marketplace_api", region: "INT", freshness: "realtime", monetized: false, program: null },
  aliexpress: { origin: "affiliate_api", region: "INT", freshness: "realtime", monetized: true, program: "AliExpress Portals (aliexpress.affiliate.product.query) — só com conta aprovada" },
  mercadolivre: { origin: "marketplace_api", region: "BR", freshness: "realtime", monetized: false, program: null },
  "mercadolivre-search": { origin: "search_link", region: "BR", freshness: "static", monetized: false, program: "Programa de Afiliados ML — só após comprovação (MELI_AFFILIATE_VERIFIED)" },
  "amazon-search": { origin: "search_link", region: "BR", freshness: "static", monetized: true, program: "Amazon Associados (tag fusionbuybr-20)" },
  seed: { origin: "demo", region: "BR", freshness: "static", monetized: false, program: null },
};

const UNKNOWN: SourceInfo = { origin: "marketplace_api", region: "BR", freshness: "realtime", monetized: false, program: null };

export function sourceInfo(connectorId: string): SourceInfo {
  return SOURCE_INFO[connectorId] ?? UNKNOWN;
}
