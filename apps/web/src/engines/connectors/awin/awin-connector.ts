/**
 * Awin · Connector (Sprint 15/16)
 * Implementa MarketplaceConnector — fonte real de Commerce Search. Descobre
 * automaticamente merchants aprovados (programmes joined), baixa e normaliza
 * feeds de produto reais, e serve buscas a partir do cache local (respeitando
 * o rate limit documentado da Awin: 5 req/min, sem martelar a API por busca).
 *
 * Nunca lança, nunca bloqueia a busca do sistema — qualquer falha = [].
 * Nunca loga token/publisherId (ver client.ts · redactEndpoint).
 */
import { logger } from "@/kernel/logger";
import { canonicalTokens, overlap, tokenSet } from "@/engines/query/tokenizer";
import { bestPrice, type Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";
import type { MarketplaceConnector } from "@/engines/connectors/connector";
import { FxRateProvider } from "@/engines/connectors/currency";
import { awinConfig } from "./config";
import { feedConfig } from "@/engines/feed/config";
import { AwinApiClient } from "./client";
import { normalizeAwinFeed } from "./normalizer";
import type { AwinHealth, AwinHealthState, AwinProgramme } from "./types";

const log = logger.child("awin-connector");
const MAX_MERCHANTS_PER_REFRESH = 15; // respeita o rate limit (5 req/min) num ciclo de cache de 1h

const MESSAGES: Record<AwinHealthState, string> = {
  READY: "Conectado. Merchants aprovados e feeds sendo servidos normalmente.",
  WAITING_CREDENTIALS: "Faltam AWIN_OAUTH_TOKEN e/ou AWIN_PUBLISHER_ID no ambiente. Configure para ativar.",
  WAITING_APPROVAL: "Credenciais válidas, mas nenhum programa (merchant) aprovado ainda para este publisher.",
  AUTH_ERROR: "Token OAuth rejeitado pela Awin (inválido ou expirado). Gere um novo token no painel da Awin.",
  API_ERROR: "A API da Awin respondeu com erro inesperado. Veja lastError/lastStatusCode para detalhes.",
  RATE_LIMIT: "Limite de requisições da Awin foi atingido (5 req/min). Aguardando a janela liberar.",
};

export class AwinConnector implements MarketplaceConnector {
  readonly id = "awin";
  readonly label = "Awin";

  private products: Product[] = [];
  private programmesApproved = 0;
  private feedsActive = 0;
  private feedsUnavailable = 0;
  private lastSyncAt: string | null = null;
  private refreshing: Promise<void> | null = null;
  private lastRefreshAt = 0;
  private readonly REFRESH_TTL_MS = 60 * 60 * 1000; // 1h — evita reprocessar o catálogo a cada busca

  private readonly fx = new FxRateProvider();

  constructor(private readonly client: AwinApiClient = new AwinApiClient()) {}

  isConfigured(): boolean {
    return awinConfig.hasCredentials;
  }

  private async ensureCatalog(): Promise<void> {
    if (!this.isConfigured()) return;
    if (this.refreshing) return this.refreshing;
    const fresh = this.lastRefreshAt > 0 && Date.now() - this.lastRefreshAt < this.REFRESH_TTL_MS;
    if (fresh) return;
    this.refreshing = this.refreshCatalog().finally(() => {
      this.refreshing = null;
      this.lastRefreshAt = Date.now();
    });
    return this.refreshing;
  }

  private async refreshCatalog(): Promise<void> {
    try {
      const programmes = await this.client.listJoinedProgrammes();
      this.programmesApproved = programmes.filter((p) => p.status === "joined").length;

      const subset = programmes.slice(0, MAX_MERCHANTS_PER_REFRESH);
      const results = await Promise.all(subset.map((p) => this.client.downloadFeed(p)));
      const usdBrlRate = await this.fx.getUsdToBrlRate();

      const allProducts: Product[] = [];
      let active = 0;
      let unavailable = 0;
      for (const r of results) {
        if (r.available && r.products.length > 0) {
          active++;
          allProducts.push(...normalizeAwinFeed(r.products, r.programme, { usdBrlRate }));
        } else {
          unavailable++;
        }
      }
      this.feedsActive = active;
      this.feedsUnavailable = unavailable;
      this.products = allProducts;
      this.lastSyncAt = new Date().toISOString();
      log.info("catalog refreshed", { merchants: subset.length, feedsActive: active, feedsUnavailable: unavailable, products: allProducts.length });
    } catch {
      // client.ts já classificou e logou o erro (sem token/publisherId) — nada mais a fazer aqui.
      // O restante do Fusion Buy continua funcionando: search() simplesmente não ganha produtos Awin.
    }
  }

  async search(query: ProductQuery): Promise<Product[]> {
    if (!this.isConfigured()) return [];
    // Com o Feed Engine ativo (AWIN_DATAFEED_API_KEY), o catálogo da Awin já é
    // servido do banco pelo conector awin-feed. Baixar feeds pela Publisher API
    // aqui só atrasava a busca: em 01/12/2026, com o token novo, todos os
    // downloads voltavam 403/404 (~1,5 s por instância) e nenhum produto.
    if (feedConfig.hasCredentials) return [];
    await this.ensureCatalog();

    const queryTokens = (query.keywords ?? []).flatMap((k) => canonicalTokens(k));
    const brandTokens = query.brand ? canonicalTokens(query.brand) : [];

    return this.products.filter((p) => {
      const pset = tokenSet([p.title, p.description, p.brand.name, p.category.name].join(" "));
      if (brandTokens.length > 0 && !brandTokens.some((t) => pset.has(t))) return false;
      const price = bestPrice(p);
      if (query.priceMax != null && price > query.priceMax) return false;
      if (query.priceMin != null && price < query.priceMin) return false;
      if (queryTokens.length > 0 && overlap(queryTokens, pset) === 0) return false;
      return true;
    });
  }

  /**
   * Health real do conector (Sprint 16): READY / WAITING_CREDENTIALS /
   * WAITING_APPROVAL / AUTH_ERROR / API_ERROR / RATE_LIMIT, com mensagem útil.
   * Nunca inclui token/publisherId/header — ver client.status().
   */
  async health(): Promise<AwinHealth> {
    const configured = this.isConfigured();
    const clientStatus = this.client.status();

    let state: AwinHealthState;
    if (!configured) {
      state = "WAITING_CREDENTIALS";
    } else if (clientStatus.lastErrorKind === "auth") {
      state = "AUTH_ERROR";
    } else if (clientStatus.lastErrorKind === "rate_limit") {
      state = "RATE_LIMIT";
    } else if (clientStatus.lastErrorKind === "api") {
      state = "API_ERROR";
    } else if (this.programmesApproved === 0) {
      state = "WAITING_APPROVAL";
    } else {
      state = "READY";
    }

    return {
      state,
      message: MESSAGES[state],
      configured,
      merchantsFound: this.programmesApproved,
      programmesApproved: this.programmesApproved,
      feedsActive: this.feedsActive,
      feedsUnavailable: this.feedsUnavailable,
      productsIndexed: this.products.length,
      lastError: clientStatus.lastError,
      lastEndpoint: clientStatus.lastEndpoint,
      lastStatusCode: clientStatus.lastStatusCode,
      lastLatencyMs: clientStatus.lastLatencyMs,
      lastSyncAt: this.lastSyncAt,
    };
  }

  /** Programmes descobertos (para o relatório da sprint). */
  async programmes(): Promise<AwinProgramme[]> {
    if (!this.isConfigured()) return [];
    try {
      return await this.client.listJoinedProgrammes();
    } catch {
      return [];
    }
  }
}
