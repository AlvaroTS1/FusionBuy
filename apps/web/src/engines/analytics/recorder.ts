/**
 * Analytics · Recorder (Sprint 11)
 * Porta + implementação em buffer. Nunca lança; nunca bloqueia a UI.
 * Não guarda segredos/tokens — apenas eventos de produto.
 */
import type { AnalyticsEvent, RecordedEvent } from "./events";

export interface AnalyticsPort {
  record(event: AnalyticsEvent): void;
  recent(limit?: number): RecordedEvent[];
  counts(): Record<string, number>;
}

const CAP = 200;

export class InMemoryAnalytics implements AnalyticsPort {
  private buffer: RecordedEvent[] = [];
  constructor(private readonly now: () => string = () => new Date().toISOString()) {}

  record(event: AnalyticsEvent): void {
    this.buffer = [{ event, at: this.now() }, ...this.buffer].slice(0, CAP);
  }
  recent(limit = 50): RecordedEvent[] {
    return this.buffer.slice(0, limit);
  }
  counts(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const r of this.buffer) out[r.event.type] = (out[r.event.type] ?? 0) + 1;
    return out;
  }
}

/** Recorder nulo (opt-out / SSR). */
export const nullAnalytics: AnalyticsPort = {
  record() {},
  recent() {
    return [];
  },
  counts() {
    return {};
  },
};
