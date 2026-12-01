import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { serverLinkResolver } from "@/lib/server-link-engine";
import { buildHealthReport } from "@/engines/link-engine/health";
import { toHttp } from "@/kernel/errors";

export const dynamic = "force-dynamic";

/**
 * Health Monitor do Fusion Commerce Link Engine™.
 * Mostra, por provedor: estado (READY/WAITING_CREDENTIALS/WAITING_APPROVAL/
 * DISABLED/ERROR), credenciais exigidas, capacidades, além de cache e
 * estatísticas agregadas de resolução. Rota nova, aditiva — não altera
 * nenhuma API existente.
 */
export async function GET(req: Request) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  try {
    const registry = serverLinkResolver.registryRef();
    const cache = serverLinkResolver.cacheRef();
    const recorder = serverLinkResolver.recorderRef();
    const report = buildHealthReport(registry.health(), cache.stats(), recorder.stats());

    // Sprint 14: resumo de métricas reais em nível superior — sem alterar o
    // contrato existente (stats/cache continuam presentes como sempre).
    const metrics = {
      totalLinksResolved: report.stats.resolved,
      fallbacks: report.stats.fallbackOriginal,
      cacheHits: report.cache.hits,
      cacheMisses: report.cache.misses,
      avgLatencyMs: report.stats.avgLatencyMs,
    };

    return NextResponse.json({ engine: "Fusion Commerce Link Engine", ...report, metrics });
  } catch (err) {
    const { status, body } = toHttp(err);
    return NextResponse.json(body, { status });
  }
}
