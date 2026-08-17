/**
 * GET /api/feed/health (Operação Feed Engine)
 * Estado de cada merchant configurado: status, última sincronização, qtde de
 * produtos, tempo da última rodada, erro. Só leitura — nunca baixa feed.
 */
import { NextResponse } from "next/server";
import { FeedRegistry } from "@/engines/feed/registry";
import { feedConfig } from "@/engines/feed/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const registry = new FeedRegistry();
  const states = await registry.states();
  const totalProducts = await registry.totalProductCount();

  return NextResponse.json({
    configured: feedConfig.hasCredentials,
    syncIntervalHours: feedConfig.syncIntervalHours(),
    merchantsConfigured: states.length,
    totalProducts,
    merchants: states,
  });
}
