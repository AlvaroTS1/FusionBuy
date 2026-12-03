/**
 * /api/feed/sync (AWIN Feed Orchestrator V2)
 * Único ponto que dispara download real de feed. Dois métodos, duas
 * autenticações — cada uma o padrão certo pro seu chamador:
 *
 *   GET  -> chamado pelo Vercel Cron (vercel.json "crons"). A Vercel injeta
 *           automaticamente "Authorization: Bearer $CRON_SECRET" quando essa
 *           env var existe — é o mecanismo OFICIAL de proteção de cron da
 *           própria plataforma. Sempre roda em modo "due" via FeedOrchestrator
 *           (fan-out concorrente, nunca sequencial — ver orchestrator.ts).
 *   POST -> uso manual (FeedAdmin), protegido por x-feed-admin-secret.
 *           POST /api/feed/sync?merchant=nike-br -> SÓ esse merchant, direto
 *             (é o "worker" unitário — chamado também internamente pelo
 *             próprio orquestrador, uma invocação HTTP isolada por merchant).
 *           POST /api/feed/sync?mode=due  -> fan-out só de quem está atrasado
 *           POST /api/feed/sync (sem parâmetro) ou ?mode=all -> fan-out de
 *             TODOS os merchants configurados, ignorando staleness.
 *
 * Sem o segredo correspondente configurado, cada método recusa TUDO
 * (fail-closed, mesma disciplina do webhook da Stripe) — endpoint que aciona
 * chamada externa + escreve no banco não pode ficar público.
 *
 * Causa raiz eliminada (auditoria anterior): a versão antiga processava todos
 * os merchants num `for` sequencial dentro desta mesma função com
 * maxDuration=60 — o cron avançava só o primeiro da lista antes do teto de
 * tempo, os demais nunca eram tentados. Agora cada merchant é uma invocação
 * HTTP independente (FeedOrchestrator.dispatch), disparada em lotes
 * concorrentes — a falha ou lentidão de um nunca compartilha processo, heap
 * ou timeout com outro. Ver src/engines/feed/orchestrator.ts.
 */
import { NextResponse } from "next/server";
import { titan } from "@/lib/titan";
import { FeedRegistry } from "@/engines/feed/registry";
import { feedConfig } from "@/engines/feed/config";
import { FeedOrchestrator } from "@/engines/feed/orchestrator";

export const dynamic = "force-dynamic";
// 300s (teto da Vercel com Fluid Compute): feeds grandes (Casas Bahia, Adidas) não
// cabiam em 60s e eram interrompidos no meio — catálogo ficava parcial.
export const maxDuration = 300;

/**
 * Origem PÚBLICA para invocar os workers. Causa real (01/12/2026): o cron
 * chega pela URL do deployment (*.vercel.app), protegida por Vercel
 * Authentication — o worker recebia 302 -> página de login (HTTP 200 sem
 * JSON) e TODOS os 57 merchants falhavam com "resposta inesperada do worker".
 * Prioridade: FEED_WORKER_ORIGIN -> domínio de produção da Vercel -> origem da requisição.
 */
function workerOrigin(req: Request): string {
  const explicit = process.env.FEED_WORKER_ORIGIN?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) return `https://${prod.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  return new URL(req.url).origin;
}

/** Vercel Cron — autenticação padrão da própria plataforma (CRON_SECRET). */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    if (auth) await titan.relatar("auth_fail", "MEDIO", "APOLO: cron do feed com segredo incorreto", { origem: titan.codigoIp(req) }, { agrupar: "feed_cron_fail" });
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }

  const adminSecret = feedConfig.adminSecret();
  if (!adminSecret) {
    return NextResponse.json({ error: "FEED_ADMIN_SECRET não configurado — necessário para o orquestrador disparar cada merchant isoladamente" }, { status: 500 });
  }

  const origin = workerOrigin(req);
  const orchestrator = new FeedOrchestrator();
  const report = await orchestrator.dispatch({ origin, adminSecret, mode: "due" });
  return NextResponse.json({ trigger: "cron", report });
}

export async function POST(req: Request) {
  const secret = feedConfig.adminSecret();
  const provided = req.headers.get("x-feed-admin-secret");
  if (!secret || provided !== secret) {
    if (provided) await titan.relatar("auth_fail", "MEDIO", "APOLO: segredo de admin do feed incorreto", { origem: titan.codigoIp(req) }, { agrupar: "feed_admin_fail" });
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }

  const registry = new FeedRegistry();
  const url = new URL(req.url);
  const merchantKey = url.searchParams.get("merchant");
  const mode = url.searchParams.get("mode");

  // Worker unitário: SEMPRE um merchant só, síncrono, direto — sem fan-out.
  // É este mesmo caminho que o orquestrador chama internamente por HTTP.
  if (merchantKey) {
    const allMerchants = await registry.merchants();
    const merchant = allMerchants.find((m) => m.merchantKey === merchantKey);
    if (!merchant) return NextResponse.json({ error: `merchant desconhecido: ${merchantKey}` }, { status: 404 });
    const result = await registry.syncMerchant(merchant);
    return NextResponse.json({ results: [result] });
  }

  const origin = workerOrigin(req);
  const orchestrator = new FeedOrchestrator(registry);
  const report = await orchestrator.dispatch({ origin, adminSecret: secret, mode: mode === "due" ? "due" : "all" });
  return NextResponse.json({ report });
}
