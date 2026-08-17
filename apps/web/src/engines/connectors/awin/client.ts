/**
 * Awin · API Client (Sprint 15/16)
 * Cliente oficial (api.awin.com), confirmado ao vivo contra help.awin.com antes
 * da implementação. Reaproveita as primitivas de resiliência já existentes
 * (@/engines/connectors/resilience): retry com backoff, rate limiter (token
 * bucket) e cache TTL — nada duplicado.
 *
 * Endpoints reais usados (nenhum inventado):
 *  - GET  /publishers/{id}/programmes?relationship=joined&countryCode=XX
 *  - GET  /publishers/{id}/awinfeeds/download/{advertiserId}-retail-{locale}
 *  - POST /publishers/{id}/linkbuilder/generate
 *  - GET  /publishers/{id}/linkbuilder/quota
 *
 * Rate limit documentado: publishers devem se limitar a 5 req/min; sem
 * requisições concorrentes ao feed do mesmo advertiser.
 *
 * Segurança (Sprint 16): NUNCA loga OAuth Token, Publisher ID ou o header
 * Authorization. Todo endpoint logado passa por redactEndpoint() antes —
 * substitui o publisherId por "{publisherId}" no caminho.
 */
import { logger } from "@/kernel/logger";
import { withRetry, RateLimiter, TtlCache } from "@/engines/connectors/resilience";
import { ConnectorAuthError, ConnectorHttpError, ConnectorTimeoutError } from "@/engines/connectors/http";
import { awinConfig } from "./config";
import { awinHttp, type AwinHttp } from "./http";
import { parseAwinFeedJsonl } from "./feed-parser";
import type { AwinErrorKind, AwinFeedProduct, AwinLinkBuilderQuota, AwinLinkBuilderResponse, AwinProgramme } from "./types";

const BASE = "https://api.awin.com";
const PROGRAMMES_TTL_MS = 60 * 60 * 1000; // 1h — a lista de merchants aprovados muda raramente
const FEED_TTL_MS = 60 * 60 * 1000; // 1h — respeita "5 req/min" sem martelar a API a cada busca
const log = logger.child("awin");

export interface FeedResult {
  programme: AwinProgramme;
  products: AwinFeedProduct[];
  available: boolean; // false = 404 (merchant sem feed) — não é erro
}

/** Substitui o publisherId no caminho por um placeholder — nunca loga o valor real. */
export function redactEndpoint(url: string): string {
  const publisherId = awinConfig.publisherId();
  const path = url.replace(BASE, "");
  return publisherId ? path.split(publisherId).join("{publisherId}") : path;
}

/** Classifica o erro em auth | rate_limit | api, extraindo status quando disponível. */
export function classifyError(err: unknown): { kind: AwinErrorKind; status: number | null; message: string } {
  if (err instanceof ConnectorAuthError) return { kind: "auth", status: err.status, message: "autenticação falhou (token inválido/expirado)" };
  if (err instanceof ConnectorHttpError && err.status === 429) return { kind: "rate_limit", status: 429, message: "limite de requisições excedido" };
  if (err instanceof ConnectorHttpError) return { kind: "api", status: err.status, message: `erro da API Awin (HTTP ${err.status})` };
  if (err instanceof ConnectorTimeoutError) return { kind: "api", status: null, message: "tempo esgotado ao chamar a API Awin" };
  return { kind: "api", status: null, message: err instanceof Error ? err.message : String(err) };
}

export class AwinApiClient {
  private readonly limiter = new RateLimiter(5 / 60, 3); // ~5 req/min, documentado
  private readonly programmesCache = new TtlCache<AwinProgramme[]>(PROGRAMMES_TTL_MS);
  private readonly feedCache = new TtlCache<FeedResult>(FEED_TTL_MS);

  private lastError: string | null = null;
  private lastErrorKind: AwinErrorKind = null;
  private lastEndpoint: string | null = null;
  private lastStatusCode: number | null = null;
  private lastLatencyMs: number | null = null;
  private lastSyncAt: string | null = null;

  constructor(private readonly http: AwinHttp = awinHttp) {}

  private async throttled<T>(endpoint: string, fn: () => Promise<T>): Promise<T> {
    if (!this.limiter.tryRemove()) {
      await new Promise((r) => setTimeout(r, 200)); // pequeno respiro; não bloqueia indefinidamente
    }
    const started = Date.now();
    try {
      const result = await withRetry(fn, {
        retries: 2,
        retryable: (err) => !(err instanceof ConnectorAuthError), // nunca retenta erro de autenticação
      });
      this.lastLatencyMs = Date.now() - started;
      this.lastEndpoint = endpoint;
      this.lastStatusCode = 200;
      this.lastErrorKind = null;
      this.lastError = null;
      log.info("awin call ok", { endpoint, statusCode: 200, latencyMs: this.lastLatencyMs });
      return result;
    } catch (err) {
      this.lastLatencyMs = Date.now() - started;
      this.lastEndpoint = endpoint;
      const classified = classifyError(err);
      this.lastStatusCode = classified.status;
      this.lastErrorKind = classified.kind;
      this.lastError = classified.message;
      log.warn("awin call failed", { endpoint, statusCode: classified.status, kind: classified.kind, latencyMs: this.lastLatencyMs, error: classified.message });
      throw err;
    }
  }

  async listJoinedProgrammes(): Promise<AwinProgramme[]> {
    const publisherId = awinConfig.publisherId();
    const cached = this.programmesCache.get(publisherId);
    if (cached) return cached;

    const path = `/publishers/{publisherId}/programmes`;
    const url = `${BASE}/publishers/${publisherId}/programmes?relationship=joined&countryCode=${awinConfig.countryCode()}`;
    const programmes = await this.throttled(path, () => this.http.getJson<AwinProgramme[]>(url, awinConfig.oauthToken()));
    this.programmesCache.set(publisherId, programmes);
    this.lastSyncAt = new Date().toISOString();
    return programmes;
  }

  /** Baixa e normaliza o feed de um advertiser. 404 = sem feed disponível (não é erro). */
  async downloadFeed(programme: AwinProgramme): Promise<FeedResult> {
    const cacheKey = `${programme.id}:${awinConfig.locale()}`;
    const cached = this.feedCache.get(cacheKey);
    if (cached) return cached;

    const path = `/publishers/{publisherId}/awinfeeds/download/${programme.id}-retail-${awinConfig.locale()}`;
    const url = `${BASE}${path.replace("{publisherId}", awinConfig.publisherId())}`;
    try {
      const text = await this.throttled(path, () => this.http.getText(url, awinConfig.oauthToken()));
      const products = parseAwinFeedJsonl(text);
      const result: FeedResult = { programme, products, available: true };
      this.feedCache.set(cacheKey, result);
      this.lastSyncAt = new Date().toISOString();
      return result;
    } catch (err) {
      if (err instanceof ConnectorHttpError && err.status === 404) {
        const result: FeedResult = { programme, products: [], available: false };
        this.feedCache.set(cacheKey, result);
        this.lastErrorKind = null; // 404 de feed ausente não é uma condição de erro do sistema
        this.lastError = null;
        return result; // merchant sem feed — estado esperado, não um erro
      }
      return { programme, products: [], available: false };
    }
  }

  /** Gera um deep link REAL via Link Builder API. Nunca lança — undefined em falha. */
  async generateDeepLink(advertiserId: number, destinationUrl: string): Promise<AwinLinkBuilderResponse | null> {
    const path = `/publishers/{publisherId}/linkbuilder/generate`;
    const url = `${BASE}/publishers/${awinConfig.publisherId()}/linkbuilder/generate`;
    try {
      return await this.throttled(path, () => this.http.postJson<AwinLinkBuilderResponse>(url, awinConfig.oauthToken(), { advertiserId, destinationUrl }));
    } catch {
      return null;
    }
  }

  async getQuota(): Promise<AwinLinkBuilderQuota | null> {
    const path = `/publishers/{publisherId}/linkbuilder/quota`;
    const url = `${BASE}/publishers/${awinConfig.publisherId()}/linkbuilder/quota`;
    try {
      return await this.throttled(path, () => this.http.getJson<AwinLinkBuilderQuota>(url, awinConfig.oauthToken()));
    } catch {
      return null;
    }
  }

  /** Diagnóstico completo — nunca inclui token/publisherId/header. */
  status() {
    return {
      lastError: this.lastError,
      lastErrorKind: this.lastErrorKind,
      lastEndpoint: this.lastEndpoint,
      lastStatusCode: this.lastStatusCode,
      lastLatencyMs: this.lastLatencyMs,
      lastSyncAt: this.lastSyncAt,
      quotaRemaining: this.limiter.available,
    };
  }
}

export { ConnectorTimeoutError, ConnectorAuthError, ConnectorHttpError };
