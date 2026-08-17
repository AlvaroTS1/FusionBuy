/**
 * Kernel · Health Check
 * Estado das dependencias, para /api/health e diagnostico.
 */
import { config } from "./config";
import { features } from "./feature-flags";

export interface HealthReport {
  status: "ok" | "degraded";
  version: string;
  uptimeSec: number;
  features: ReturnType<typeof features.snapshot>;
  dependencies: {
    database: "connected" | "disabled" | "unknown";
    llm: "configured" | "disabled";
  };
  timestamp: string;
}

const startedAt = Date.now();

export function health(): HealthReport {
  const snapshot = features.snapshot();
  // "degraded" quando roda em modo demo (sem DB) — funcional, mas nao persistente.
  const status: HealthReport["status"] = snapshot.database ? "ok" : "degraded";
  return {
    status,
    version: "0.1.0",
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    features: snapshot,
    dependencies: {
      database: config.database.enabled ? "connected" : "disabled",
      llm: config.llm.enabled ? "configured" : "disabled",
    },
    timestamp: new Date().toISOString(),
  };
}
