/**
 * /api/titan/pulso — batimento da sentinela APOLO + reenvio da fila.
 *   GET  pelo Vercel Cron (Authorization: Bearer $CRON_SECRET), ou
 *   GET/POST com x-titan-pulso (HMAC com o segredo da sentinela; só o TITAN tem).
 *   ?teste=info|alto  → envia um evento de TESTE identificado (controlado, sem dado real).
 * Sem autenticação: 404 (o endpoint não existe para terceiros).
 */
import { NextResponse } from "next/server";
import { titan } from "@/lib/titan";

export const dynamic = "force-dynamic";

function autorizado(req: Request): boolean {
  const cron = process.env.CRON_SECRET;
  if (cron && req.headers.get("authorization") === `Bearer ${cron}`) return true;
  return titan.pulsoValido(req);
}

async function pulso(req: Request) {
  if (!titan.ligada() || !autorizado(req)) return new NextResponse("Not Found", { status: 404 });
  const u = new URL(req.url);
  const teste = u.searchParams.get("teste");
  const info = {
    commit: (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 12), ambiente: process.env.VERCEL_ENV || "local",
    regiao: process.env.VERCEL_REGION || "", deploy: (process.env.VERCEL_DEPLOYMENT_ID || "").slice(0, 32),
  };
  await titan.relatar("heartbeat", "INFO", "APOLO: batimento do Fusion Buy", info, { agrupar: "pulso:" + Date.now() });
  if (teste === "info" || teste === "alto") {
    const id = (u.searchParams.get("id") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    await titan.relatar("teste", teste === "alto" ? "ALTO" : "INFO", `TESTE TITAN controlado (APOLO) ${id}`.trim(),
      { teste: true, id, ...info }, { agrupar: "teste:" + Date.now() });
  }
  const r = await titan.esvaziar(100);
  return NextResponse.json({ ok: true, sentinela: titan.id, ...r, ...info });
}

export const GET = pulso;
export const POST = pulso;
