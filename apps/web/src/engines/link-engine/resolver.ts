/**
 * Fusion Commerce Link Engine™ · Resolver (Sprint 13)
 * Fluxo: recebe url -> valida -> consulta cache -> consulta Registry ->
 * existe provider? sim: resolve (com timeout) | não: devolve a url original.
 * NUNCA lança, NUNCA bloqueia a compra — na dúvida, sempre a url original.
 */
import { logger } from "@/kernel/logger";
import type { ResolvedLink } from "./types";
import { LinkCache } from "./cache";
import { ProviderRegistry } from "./registry";
import { InMemoryLinkRecorder, type LinkEngineRecorder } from "./health";

const log = logger.child("link-engine");

export interface ResolverDeps {
  timeoutMs?: number;
  cacheTtlMs?: number;
  now?: () => number;
  /** Sinal de timeout injetável — testes usam uma versão instantânea (sem esperar tempo real). */
  timeoutSignal?: (ms: number) => Promise<never>;
}

function defaultTimeoutSignal(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error("timeout")), ms);
  });
}

function fallback(url: string, reason: string, latencyMs: number): ResolvedLink {
  return {
    originalUrl: url,
    resolvedUrl: url,
    provider: null,
    affiliate: false,
    tracking: null,
    timestamp: new Date().toISOString(),
    status: "fallback",
    reason,
    latencyMs,
  };
}

export class LinkResolver {
  private readonly cache: LinkCache;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  private readonly timeoutSignal: (ms: number) => Promise<never>;

  constructor(
    private readonly registry: ProviderRegistry = new ProviderRegistry(),
    private readonly recorder: LinkEngineRecorder = new InMemoryLinkRecorder(),
    deps: ResolverDeps = {},
  ) {
    this.now = deps.now ?? (() => Date.now());
    this.cache = new LinkCache(deps.cacheTtlMs ?? 6 * 60 * 60 * 1000, this.now);
    this.timeoutMs = deps.timeoutMs ?? 3000;
    this.timeoutSignal = deps.timeoutSignal ?? defaultTimeoutSignal;
  }

  async resolve(url: string): Promise<ResolvedLink> {
    const started = this.now();

    if (typeof url !== "string" || url.trim().length === 0) {
      return fallback(url ?? "", "invalid_url", this.now() - started);
    }
    try {
      // eslint-disable-next-line no-new
      new URL(url);
    } catch {
      return fallback(url, "invalid_url", this.now() - started);
    }

    const cached = this.cache.get(url);
    if (cached) return cached;

    const provider = this.registry.findFor(url);
    if (!provider) {
      const result = fallback(url, "no_provider", this.now() - started);
      this.recorder.record({ type: "FallbackOriginal", reason: "no_provider" });
      this.cache.set(url, result);
      return result;
    }

    try {
      const result = await Promise.race([provider.resolve(url), this.timeoutSignal(this.timeoutMs)]);
      const latencyMs = this.now() - started;
      const final: ResolvedLink = { ...result, latencyMs };

      this.recorder.record({ type: "LinkResolved", provider: provider.id, affiliate: final.affiliate, latencyMs });
      this.recorder.record({ type: "ProviderLatency", provider: provider.id, latencyMs });
      if (final.affiliate) this.recorder.record({ type: "AffiliateResolved", provider: provider.id, latencyMs });
      if (final.status !== "resolved") this.recorder.record({ type: "FallbackOriginal", reason: final.reason ?? "unknown" });

      this.cache.set(url, final);
      return final;
    } catch (err) {
      const latencyMs = this.now() - started;
      const reason = /timeout/i.test(String(err)) ? "timeout" : "provider_error";
      this.recorder.record({ type: "ProviderUnavailable", provider: provider.id, reason });
      log.warn(`${provider.id} ${reason}`, { provider: provider.id, reason });
      return fallback(url, reason, latencyMs);
    }
  }

  registryRef(): ProviderRegistry {
    return this.registry;
  }
  cacheRef(): LinkCache {
    return this.cache;
  }
  recorderRef(): LinkEngineRecorder {
    return this.recorder;
  }
}
