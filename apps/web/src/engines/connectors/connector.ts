/**
 * Connectors · Interface comum (Fase 6)
 * Cada marketplace tem um conector INDEPENDENTE que implementa esta porta.
 * Regra: sem raspagem indiscriminada. Enquanto nao houver API/feed autorizado,
 * o conector permanece como adapter (isConfigured=false) e retorna [].
 */
import type { Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";

export interface MarketplaceConnector {
  readonly id: string;
  readonly label: string;
  /** True quando ha credenciais/integracao autorizada disponivel. */
  isConfigured(): boolean;
  /** Busca produtos no parceiro. Adapter-only retorna [] ate ser configurado. */
  search(query: ProductQuery): Promise<Product[]>;
}

export interface ConnectorStatus {
  id: string;
  label: string;
  configured: boolean;
  /** Participa da busca no mercado padrão (BR)? false = configurado, mas fora (ex.: eBay EUA). */
  searchable?: boolean;
  /** Origem/monetização declaradas (source-info.ts) — auditoria, nunca ranking. */
  source?: import("./source-info").SourceInfo;
}
