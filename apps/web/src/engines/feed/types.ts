/**
 * Feed Engine · Tipos (Operação Feed Engine)
 * Motor NOVO e independente do AwinConnector antigo (que não é alterado).
 * Sincroniza catálogos oficiais para um banco LOCAL — a busca do usuário
 * nunca baixa feed, apenas lê o que já foi importado.
 */

/** Um merchant configurado para sincronização (via env, ver config.ts). */
export interface FeedMerchantConfig {
  merchantKey: string; // estável, nosso identificador interno (ex.: "nike-br")
  merchantName: string; // rótulo exibível (ex.: "Nike BR")
  awinAdvertiserId: number; // id do programme/advertiser na Awin (auditoria/link)
  feedId: string; // "fid" — Feed ID gerado via Create-a-Feed no dashboard da Awin
}

/** Uma linha já parseada do CSV oficial da Awin (colunas confirmadas na doc). */
export interface FeedRow {
  aw_deep_link?: string;
  product_name?: string;
  aw_product_id?: string;
  merchant_product_id?: string;
  merchant_image_url?: string;
  aw_image_url?: string;
  description?: string;
  search_price?: string;
  store_price?: string;
  merchant_name?: string;
  merchant_id?: string;
  category_name?: string;
  brand_name?: string;
  currency?: string;
  condition?: string;
  in_stock?: string;
  ean?: string;
  isbn?: string;
  upc?: string;
  mpn?: string;
  product_GTIN?: string;
  basket_link?: string;
  [key: string]: string | undefined;
}

/** Produto já normalizado para o formato universal do Fusion Buy (types.ts do Product Index). */
export interface FeedProductRecord {
  merchantKey: string;
  merchantName: string;
  externalId: string; // aw_product_id ou merchant_product_id — chave de diff
  gtin: string | null;
  title: string;
  description: string;
  brand: string;
  category: string;
  priceBRL: number;
  imageUrl: string;
  deeplink: string;
  inStock: boolean;
}

export type FeedMerchantStatus = "idle" | "syncing" | "ready" | "error";

export interface FeedMerchantState {
  merchantKey: string;
  merchantName: string;
  awinAdvertiserId: number;
  feedId: string;
  status: FeedMerchantStatus;
  productCount: number;
  lastSyncAt: string | null;
  lastDurationMs: number | null;
  lastError: string | null;
  /** Orquestrador V2 (unidade independente por merchant): zera em sucesso, incrementa em falha. */
  retryCount: number;
  /** Orquestrador V2: enquanto no futuro, o merchant não é considerado "due" (backoff exponencial). */
  nextRetryAt: string | null;
}

export interface FeedSyncResult {
  merchantKey: string;
  ok: boolean;
  added: number;
  updated: number;
  removed: number;
  total: number;
  durationMs: number;
  error: string | null;
}
