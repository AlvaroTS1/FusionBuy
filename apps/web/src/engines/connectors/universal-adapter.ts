/**
 * Connectors · Universal Adapter (base, Sprint 7)
 * Todo adapter concreto herda esta base, que entrega de graça:
 * feature flag, derivação de estado/credenciais, timeout, retry, rate limit,
 * circuit breaker, cache e logs. Subclasses só implementam doSearch/doGetProduct.
 *
 * Regra: sem credenciais/estado != READY -> search() retorna [] (nunca inventa).
 */
import { logger } from "@/kernel/logger";
import type { Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";
import { CircuitBreaker, RateLimiter, TtlCache, withRetry } from "./resilience";
import type {
  AdapterHealth,
  Capabilities,
  IntegrationState,
  PlatformSpec,
  UniversalConnector,
} from "./universal-connector";

const log = logger.child("hub");

export interface AdapterRuntime {
  timeoutMs?: number;
  ratePerSec?: number;
  rateBurst?: number;
  cacheTtlMs?: number;
  breakerThreshold?: number;
  breakerCooldownMs?: number;
}

function flagName(id: string): string {
  return "FEATURE_" + id.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}

export abstract class UniversalAdapter implements UniversalConnector {
  readonly id: string;
  readonly label: string;

  private readonly breaker: CircuitBreaker;
  private readonly limiter: RateLimiter;
  private readonly cache: TtlCache<Product[]>;
  private readonly timeoutMs: number;

  private lastSyncAt: string | null = null;
  private latencyMs: number | null = null;
  private lastError: string | null = null;

  constructor(private readonly platform: PlatformSpec, rt: AdapterRuntime = {}) {
    this.id = platform.id;
    this.label = platform.label;
    this.timeoutMs = rt.timeoutMs ?? 6000;
    this.limiter = new RateLimiter(rt.ratePerSec ?? 5, rt.rateBurst ?? rt.ratePerSec ?? 5);
    this.cache = new TtlCache<Product[]>(rt.cacheTtlMs ?? 60_000);
    this.breaker = new CircuitBreaker(rt.breakerThreshold ?? 5, rt.breakerCooldownMs ?? 30_000);
  }

  spec(): PlatformSpec {
    return this.platform;
  }
  capabilities(): Capabilities {
    return this.platform.capabilities;
  }

  /** Flag individual do adapter (FEATURE_<ID>). Default: ligado se não definido. */
  protected enabled(): boolean {
    const v = process.env[flagName(this.id)];
    return v == null || v === "" ? true : v.toLowerCase() === "on" || v === "1" || v.toLowerCase() === "true";
  }

  /** Todas as credenciais declaradas estão presentes no ambiente? */
  protected hasCredentials(): boolean {
    if (this.platform.credentials.length === 0) return this.platform.auth === "NONE";
    return this.platform.credentials.every((k) => Boolean(process.env[k]));
  }

  state(): IntegrationState {
    const s = this.platform.baseState;
    if (s === "NOT_SUPPORTED" || s === "DEPRECATED") return s;
    if (this.platform.auth === "NONE") return "READY";
    if (this.hasCredentials()) return "READY";
    return this.platform.needsApproval ? "WAITING_APPROVAL" : "WAITING_CREDENTIALS";
  }

  /** Participa da busca somente se habilitado E pronto. */
  isConfigured(): boolean {
    return this.enabled() && this.state() === "READY";
  }

  async authenticate(): Promise<boolean> {
    try {
      return await this.doAuthenticate();
    } catch (err) {
      this.lastError = String(err);
      return false;
    }
  }

  async search(query: ProductQuery): Promise<Product[]> {
    if (!this.isConfigured()) return []; // sem credencial/flag -> nunca inventa
    const key = JSON.stringify({ k: query.keywords, b: query.brand, mx: query.priceMax, mn: query.priceMin });
    const cached = this.cache.get(key);
    if (cached) return cached;

    if (!this.limiter.tryRemove()) {
      log.warn(`${this.id} rate_limited`, { connector: this.id });
      return [];
    }

    const started = Date.now();
    try {
      const products = await this.breaker.exec(() =>
        withRetry(() => this.withTimeout(this.doSearch(query)), {
          retries: 2,
          retryable: (e) => !/circuit_open|auth/i.test(String(e)),
        }),
      );
      this.latencyMs = Date.now() - started;
      this.lastSyncAt = new Date().toISOString();
      this.lastError = null;
      this.cache.set(key, products);
      log.info(`${this.id} ok`, { connector: this.id, count: products.length, latencyMs: this.latencyMs });
      return products;
    } catch (err) {
      this.latencyMs = Date.now() - started;
      this.lastError = String(err);
      log.warn(`${this.id} error`, { connector: this.id, error: this.lastError, breaker: this.breaker.state });
      return [];
    }
  }

  async getProduct(externalId: string): Promise<Product | null> {
    if (!this.isConfigured()) return null;
    try {
      return await this.withTimeout(this.doGetProduct(externalId));
    } catch (err) {
      this.lastError = String(err);
      return null;
    }
  }

  async health(): Promise<AdapterHealth> {
    return {
      id: this.id,
      label: this.label,
      state: this.state(),
      enabled: this.enabled(),
      authenticated: this.state() === "READY" && this.hasCredentials(),
      latencyMs: this.latencyMs,
      lastSyncAt: this.lastSyncAt,
      quotaRemaining: this.limiter.available,
      lastError: this.lastError,
    };
  }

  protected async withTimeout<T>(p: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), this.timeoutMs);
    });
    try {
      return await Promise.race([p, timeout]);
    } finally {
      clearTimeout(timer!);
    }
  }

  // Template methods — subclasses concretas sobrescrevem quando há integração real.
  protected async doSearch(_query: ProductQuery): Promise<Product[]> {
    return [];
  }
  protected async doGetProduct(_externalId: string): Promise<Product | null> {
    return null;
  }
  protected async doAuthenticate(): Promise<boolean> {
    return this.hasCredentials();
  }
}
