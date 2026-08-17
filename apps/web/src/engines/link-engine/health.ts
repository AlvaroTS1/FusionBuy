/**
 * Fusion Commerce Link Engine™ · Analytics + Health Monitor (Sprint 13)
 * Eventos de observabilidade do motor + agregação para /api/link-engine.
 * Auto-contido: não reaproveita o Analytics Engine (Sprint 11) para manter o
 * Link Engine sem qualquer acoplamento a outros motores.
 */
import type { ProviderHealth, LinkProviderState } from "./types";
import type { CacheStats } from "./cache";

export type LinkEngineEvent =
  | { type: "LinkResolved"; provider: string | null; affiliate: boolean; latencyMs: number }
  | { type: "AffiliateResolved"; provider: string; latencyMs: number }
  | { type: "FallbackOriginal"; reason: string }
  | { type: "ProviderUnavailable"; provider: string; reason: string }
  | { type: "ProviderLatency"; provider: string; latencyMs: number };

export interface LinkEngineStats {
  resolved: number;
  affiliateResolved: number;
  fallbackOriginal: number;
  providerUnavailable: number;
  avgLatencyMs: number;
  byProvider: Record<string, { count: number; avgLatencyMs: number }>;
}

export interface LinkEngineRecorder {
  record(event: LinkEngineEvent): void;
  stats(): LinkEngineStats;
  recent(limit?: number): LinkEngineEvent[];
}

export class InMemoryLinkRecorder implements LinkEngineRecorder {
  private events: LinkEngineEvent[] = [];
  private latencySum = 0;
  private latencyCount = 0;
  private perProvider = new Map<string, { count: number; sum: number }>();

  record(event: LinkEngineEvent): void {
    this.events.push(event);
    if (event.type === "ProviderLatency") {
      this.latencySum += event.latencyMs;
      this.latencyCount++;
      const p = this.perProvider.get(event.provider) ?? { count: 0, sum: 0 };
      p.count++;
      p.sum += event.latencyMs;
      this.perProvider.set(event.provider, p);
    }
  }

  stats(): LinkEngineStats {
    const byProvider: Record<string, { count: number; avgLatencyMs: number }> = {};
    for (const [id, v] of this.perProvider) byProvider[id] = { count: v.count, avgLatencyMs: v.count ? v.sum / v.count : 0 };
    return {
      resolved: this.events.filter((e) => e.type === "LinkResolved").length,
      affiliateResolved: this.events.filter((e) => e.type === "AffiliateResolved").length,
      fallbackOriginal: this.events.filter((e) => e.type === "FallbackOriginal").length,
      providerUnavailable: this.events.filter((e) => e.type === "ProviderUnavailable").length,
      avgLatencyMs: this.latencyCount ? this.latencySum / this.latencyCount : 0,
      byProvider,
    };
  }

  recent(limit = 50): LinkEngineEvent[] {
    return this.events.slice(-limit).reverse();
  }
}

/** Recorder nulo — nunca falha, útil em SSR/opt-out. */
export const nullLinkRecorder: LinkEngineRecorder = {
  record() {},
  stats() {
    return { resolved: 0, affiliateResolved: 0, fallbackOriginal: 0, providerUnavailable: 0, avgLatencyMs: 0, byProvider: {} };
  },
  recent() {
    return [];
  },
};

export interface LinkEngineHealthReport {
  generatedAt: string;
  totalProviders: number;
  summary: Partial<Record<LinkProviderState, number>>;
  providers: ProviderHealth[];
  cache: CacheStats;
  stats: LinkEngineStats;
}

export function buildHealthReport(providers: ProviderHealth[], cache: CacheStats, stats: LinkEngineStats): LinkEngineHealthReport {
  const summary: Partial<Record<LinkProviderState, number>> = {};
  for (const p of providers) summary[p.state] = (summary[p.state] ?? 0) + 1;
  return { generatedAt: new Date().toISOString(), totalProviders: providers.length, summary, providers, cache, stats };
}
