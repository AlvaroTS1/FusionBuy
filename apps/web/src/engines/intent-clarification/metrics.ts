/**
 * Fusion Intent Clarification Engine™ · Métricas (Objetivo 10)
 * Recorder 100% novo e independente — NÃO toca em src/engines/analytics
 * (fora do escopo desta Sprint). Em memória, simples, testável, sem IA.
 */
export type MetricName =
  | "IntentClarified"
  | "IntentAmbiguous"
  | "ClarificationRequested"
  | "ClarificationCompleted"
  | "ProductsAnalyzed"
  | "ProductsDisplayed"
  | "OffersAnalyzed"
  | "TransparencyVerified";

export interface MetricEntry {
  name: MetricName;
  at: string; // ISO
  meta?: Record<string, unknown>;
}

class MetricsRecorder {
  private entries: MetricEntry[] = [];

  record(name: MetricName, meta?: Record<string, unknown>): void {
    this.entries.push({ name, at: new Date().toISOString(), meta });
  }

  all(): MetricEntry[] {
    return [...this.entries];
  }

  countOf(name: MetricName): number {
    return this.entries.filter((e) => e.name === name).length;
  }

  clear(): void {
    this.entries = [];
  }
}

export const clarificationMetrics = new MetricsRecorder();
