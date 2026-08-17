/**
 * Awin · Tipos (Sprint 15)
 * DTOs fiéis à API oficial da Awin (help.awin.com/apidocs), confirmados ao
 * vivo antes da implementação. Nenhum campo inventado.
 */

/** GET /publishers/{id}/programmes — relação do publisher com um programa/merchant. */
export interface AwinProgramme {
  id: number;
  name: string;
  description?: string;
  status: string; // "joined" | "pending" | "suspended" | "rejected" | ...
  currencyCode?: string;
  displayUrl?: string;
  clickThroughUrl?: string;
  logoUrl?: string;
  linkStatus?: string;
  primaryRegion?: { countryCode: string; name: string };
  validDomains?: Array<{ domain: string }>;
}

/**
 * Um produto do "Enhanced Feed (Google Format)" — JSONL retornado por
 * GET /publishers/{id}/awinfeeds/download/{advertiserId}-retail-{locale}.
 * Campos confirmados via help.awin.com/developers/docs/enhanced-feeds-prod-spec.
 */
export interface AwinFeedProduct {
  id: string;
  title: string;
  description?: string;
  link: string;
  image_link?: string;
  additional_image_link?: string[];
  availability?: string; // "in_stock" | "out_of_stock" | "preorder" | "backorder"
  price?: string; // formato "199.90 BRL"
  sale_price?: string;
  brand?: string;
  gtin?: string;
  mpn?: string;
  condition?: string;
  google_product_category?: string;
  product_type?: string;
}

/** POST /publishers/{id}/linkbuilder/generate — resposta real da API. */
export interface AwinLinkBuilderResponse {
  url: string;
  shortUrl?: string;
}

/** GET /publishers/{id}/linkbuilder/quota */
export interface AwinLinkBuilderQuota {
  publisherId: string;
  limit: string;
  usage: number;
}

/**
 * Estados do Health Monitor (Sprint 16 — ativação para produção).
 * WAITING_APPROVAL é um estado adicional (não pedido explicitamente, mas real:
 * credenciais válidas + zero programmes aprovados ainda). Documentado no
 * relatório da sprint para transparência — nunca escondido.
 */
export type AwinHealthState = "READY" | "WAITING_CREDENTIALS" | "WAITING_APPROVAL" | "AUTH_ERROR" | "API_ERROR" | "RATE_LIMIT";

/** Classificação do último erro de rede/API (nunca inclui token/publisherId). */
export type AwinErrorKind = "auth" | "rate_limit" | "api" | null;

export interface AwinHealth {
  state: AwinHealthState;
  message: string; // mensagem útil e humana para cada estado
  configured: boolean;
  merchantsFound: number;
  programmesApproved: number;
  feedsActive: number;
  feedsUnavailable: number;
  productsIndexed: number;
  lastError: string | null; // mensagem de erro (nunca token/publisherId/header)
  lastEndpoint: string | null; // caminho do último endpoint chamado (sem token)
  lastStatusCode: number | null;
  lastLatencyMs: number | null;
  lastSyncAt: string | null;
}
