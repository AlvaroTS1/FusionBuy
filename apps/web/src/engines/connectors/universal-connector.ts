/**
 * Connectors · Universal Connector (Sprint 7)
 * Interface universal que TODO adapter implementa. Estende a MarketplaceConnector
 * existente (aditivo — não quebra o contrato usado pelo SearchEngine).
 */
import type { Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";
import type { MarketplaceConnector } from "./connector";

export type IntegrationState =
  | "READY" // integração implementada e operando agora
  | "WAITING_CREDENTIALS" // código pronto; falta credencial/.env
  | "WAITING_APPROVAL" // exige aprovação do programa antes das credenciais
  | "NOT_SUPPORTED" // sem API/feed/afiliado oficial adequado
  | "DEPRECATED"; // integração descontinuada

export type SourceType = "MARKETPLACE_API" | "AFFILIATE_NETWORK" | "PRODUCT_FEED" | "BRAND_STORE" | "OPEN_DATA";

export type AuthType = "NONE" | "API_KEY" | "OAUTH2_CLIENT" | "OAUTH2_REFRESH" | "HMAC_SIGNED" | "AWS4_SIGNED";

export interface Capabilities {
  search: boolean;
  getProduct: boolean;
  images: boolean;
  price: boolean;
  stock: boolean;
  reviews: boolean;
  commission: boolean;
  affiliateLink: boolean;
}

export interface AdapterHealth {
  id: string;
  label: string;
  state: IntegrationState;
  enabled: boolean; // feature flag ligada
  authenticated: boolean;
  latencyMs: number | null;
  lastSyncAt: string | null;
  quotaRemaining: number | null;
  lastError: string | null;
}

/** Especificação declarativa de uma plataforma (o "relatório" como dado). */
export interface PlatformSpec {
  id: string; // slug estável (usado no flag FEATURE_<ID>)
  label: string;
  country: "BR" | "INT" | "GLOBAL";
  source: SourceType;
  auth: AuthType;
  restStyle: "REST" | "GRAPHQL" | "FEED" | "NONE";
  official: boolean;
  affiliate: boolean;
  feed: boolean;
  sdk: boolean;
  docs: string;
  needsApproval: boolean;
  approvalTimeDays: string | null;
  sandbox: boolean;
  rateLimit: string | null;
  credentials: string[]; // nomes das variáveis .env
  capabilities: Capabilities;
  howToSearch: string;
  howToImages: string;
  howToPrice: string;
  howToStock: string;
  howToReviews: string;
  howToCommission: string;
  howToAffiliateLink: string;
  howToBuyUrl: string;
  baseState: IntegrationState; // estado planejado quando sem credenciais
  notes?: string;
}

export interface UniversalConnector extends MarketplaceConnector {
  spec(): PlatformSpec;
  capabilities(): Capabilities;
  state(): IntegrationState;
  authenticate(): Promise<boolean>;
  getProduct(externalId: string): Promise<Product | null>;
  health(): Promise<AdapterHealth>;
}
