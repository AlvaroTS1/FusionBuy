import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { getContainer } from "@/kernel/container";
import { toHttp } from "@/kernel/errors";

export const dynamic = "force-dynamic";

/**
 * Health Monitor do Universal Commerce Hub.
 * Mostra, por adapter: estado, flag, autenticado, latência, última sync, quota,
 * capacidades e como integrar — tudo derivado do catálogo + estado real.
 */
export async function GET(req: Request) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  try {
    const { connectors } = getContainer();
    const health = await connectors.healthReport();
    const catalog = connectors.platformCatalog();
    const byId = new Map(catalog.map((p) => [p.id, p]));

    const adapters = health.adapters.map((h) => {
      const spec = byId.get(h.id);
      return {
        ...h,
        source: spec?.source ?? null,
        auth: spec?.auth ?? null,
        official: spec?.official ?? null,
        needsApproval: spec?.needsApproval ?? null,
        sandbox: spec?.sandbox ?? null,
        rateLimit: spec?.rateLimit ?? null,
        credentials: spec?.credentials ?? [],
        capabilities: spec?.capabilities ?? null,
        docs: spec?.docs ?? null,
      };
    });

    return NextResponse.json({
      hub: "Universal Commerce Connect",
      generatedAt: health.generatedAt,
      total: health.total,
      summary: health.summary,
      adapters,
    });
  } catch (err) {
    const { status, body } = toHttp(err);
    return NextResponse.json(body, { status });
  }
}
