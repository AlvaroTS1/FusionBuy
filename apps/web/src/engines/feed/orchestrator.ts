/**
 * Feed Engine · FeedOrchestrator (AWIN Feed Orchestrator V2)
 *
 * Causa raiz eliminada por este arquivo (auditoria anterior, evidência real de
 * produção): o `syncAll()` antigo processava merchants num único `for`
 * sequencial, dentro de UMA função serverless com `maxDuration=60`. O cron
 * diário conseguia avançar só o primeiro merchant da lista antes do teto de
 * tempo — os demais (ex.: Electrolux BR, Casas Bahia BR) nunca eram sequer
 * tentados, silenciosamente, para sempre.
 *
 * Por que fan-out via invocação HTTP própria, e não Worker/Queue/Redis/SQS:
 * no ambiente atual (Next.js + Vercel, sem fila já provisionada), a unidade
 * de isolamento MAIS FORTE disponível de graça é a própria invocação de
 * função serverless — cada `POST /api/feed/sync?merchant=X` roda em seu
 * PRÓPRIO processo, com seu PRÓPRIO heap e seu PRÓPRIO timeout. Nenhum
 * merchant pode travar outro porque eles literalmente não compartilham
 * processo. Isso dá exatamente as garantias pedidas (unidade independente,
 * falha de um nunca impede outro, nenhum timeout compartilhado) sem introduzir
 * infraestrutura nova. O "Worker" é o próprio `FeedRegistry.syncMerchant()`
 * (já isolado, já idempotente via diff por externalId); a "fila" é o conjunto
 * de merchants "due" recalculado a cada invocação a partir do Postgres
 * (`FeedMerchantState` já É o registro durável — sobrevive a cold start,
 * diferente de uma fila em memória).
 *
 * Escala: concorrência é limitada (default abaixo) para nunca martelar a
 * Awin nem estourar conexões simultâneas do Vercel. Se o número de merchants
 * "due" exceder o orçamento de tempo de UMA invocação, os excedentes ficam
 * "deferred" — continuam due no Postgres e são pegos automaticamente na
 * PRÓXIMA invocação (cron ou manual). Crescer para centenas de merchants é só
 * ajustar concurrency/budgetMs — nenhum redesign.
 */
import { logger } from "@/kernel/logger";
import { selectDueMerchants } from "./scheduler";
import { FeedRegistry } from "./registry";
import type { FeedMerchantConfig, FeedSyncResult } from "./types";

const log = logger.child("feed-orchestrator");

const DEFAULT_CONCURRENCY = 12; // fila contínua: 12 merchants em paralelo (cada um é uma função isolada na Vercel)
const DEFAULT_BUDGET_MS = 160_000; // para de PEGAR novos aos 160s: o último pego ainda cabe sob o maxDuration=300s

export type DispatchMode = "due" | "all";
export type MerchantOutcome = "ok" | "failed" | "deferred";

export interface MerchantDispatchOutcome {
  merchantKey: string;
  outcome: MerchantOutcome;
  result?: FeedSyncResult;
  error?: string;
}

export interface DispatchReport {
  mode: DispatchMode;
  totalMerchants: number;
  candidates: number;
  dispatched: number;
  succeeded: number;
  failed: number;
  deferred: number;
  elapsedMs: number;
  results: MerchantDispatchOutcome[];
}

export interface DispatchOptions {
  /** Origem própria (ex.: https://fusionbuy.atssistemas.ia.br) — usada para invocar o worker isoladamente. */
  origin: string;
  adminSecret: string;
  mode: DispatchMode;
  concurrency?: number;
  budgetMs?: number;
}

export class FeedOrchestrator {
  constructor(private readonly registry: FeedRegistry = new FeedRegistry()) {}

  async dispatch(opts: DispatchOptions): Promise<DispatchReport> {
    const started = Date.now();
    const concurrency = Math.max(1, opts.concurrency ?? DEFAULT_CONCURRENCY);
    const budgetMs = opts.budgetMs ?? DEFAULT_BUDGET_MS;

    const allMerchants = await this.registry.merchants();
    const byKey = new Map(allMerchants.map((m) => [m.merchantKey, m]));

    let candidates: FeedMerchantConfig[];
    if (opts.mode === "all") {
      candidates = allMerchants;
    } else {
      const states = await this.registry.states();
      candidates = selectDueMerchants(states)
        .map((s) => byKey.get(s.merchantKey))
        .filter((m): m is FeedMerchantConfig => Boolean(m));
    }

    const results: MerchantDispatchOutcome[] = [];
    let cursor = 0;

    // FILA CONTÍNUA (01/12/2026), não mais lotes fechados: no modelo antigo cada
    // lote esperava o merchant mais lento (Posthaus ~130s) antes de começar o
    // próximo, e o cron diário só avançava 1–2 lotes. Agora `concurrency`
    // "trabalhadores" puxam o próximo merchant assim que terminam o atual; só
    // param de PEGAR novos quando o orçamento acaba (os em curso terminam).
    const worker = async () => {
      while (cursor < candidates.length) {
        if (Date.now() - started >= budgetMs) return;
        const merchant = candidates[cursor++];
        try {
          const result = await this.dispatchOne(merchant, opts.origin, opts.adminSecret);
          results.push({ merchantKey: merchant.merchantKey, outcome: result.ok ? "ok" : "failed", result, error: result.error ?? undefined });
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          results.push({ merchantKey: merchant.merchantKey, outcome: "failed", error });
          log.warn("merchant failed", { merchant: merchant.merchantKey, error });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, candidates.length) }, () => worker()));

    for (const m of candidates.slice(cursor)) {
      results.push({ merchantKey: m.merchantKey, outcome: "deferred" });
      log.info("merchant skipped", { merchant: m.merchantKey, reason: "orchestrator budget exhausted — pego na proxima invocacao" });
    }

    const report: DispatchReport = {
      mode: opts.mode,
      totalMerchants: allMerchants.length,
      candidates: candidates.length,
      dispatched: results.filter((r) => r.outcome !== "deferred").length,
      succeeded: results.filter((r) => r.outcome === "ok").length,
      failed: results.filter((r) => r.outcome === "failed").length,
      deferred: results.filter((r) => r.outcome === "deferred").length,
      elapsedMs: Date.now() - started,
      results,
    };

    log.info("dispatch finished", {
      mode: report.mode,
      totalMerchants: report.totalMerchants,
      candidates: report.candidates,
      succeeded: report.succeeded,
      failed: report.failed,
      deferred: report.deferred,
      elapsedMs: report.elapsedMs,
    });

    return report;
  }

  /**
   * Dispara UM merchant como invocação HTTP independente (o "worker" real é
   * FeedRegistry.syncMerchant, exposto via POST /api/feed/sync?merchant=X) —
   * isolamento total de falha/tempo/memória: essa chamada vira uma nova
   * invocação de função serverless, sem processo/heap compartilhado com as
   * demais do mesmo lote.
   */
  private async dispatchOne(merchant: FeedMerchantConfig, origin: string, adminSecret: string): Promise<FeedSyncResult> {
    log.info("merchant started", { merchant: merchant.merchantKey });
    const url = `${origin}/api/feed/sync?merchant=${encodeURIComponent(merchant.merchantKey)}`;
    // redirect "manual": um 30x aqui é quase sempre a tela de login da Vercel
    // (URL de deployment protegida) — melhor falhar dizendo isso do que seguir
    // o redirect e receber um HTML 200 sem resultado.
    const res = await fetch(url, { method: "POST", headers: { "x-feed-admin-secret": adminSecret }, redirect: "manual" });
    const body = await res.json().catch(() => null);
    const result: FeedSyncResult | undefined = body?.results?.[0];

    if (!result) {
      const error = res.status >= 300 && res.status < 400
        ? `worker redirecionado (HTTP ${res.status}) — origem protegida; defina FEED_WORKER_ORIGIN com o domínio público`
        : `resposta inesperada do worker (HTTP ${res.status})`;
      log.warn("merchant failed", { merchant: merchant.merchantKey, error });
      return { merchantKey: merchant.merchantKey, ok: false, added: 0, updated: 0, removed: 0, total: 0, durationMs: 0, error };
    }

    if (result.ok) {
      log.info("merchant finished", {
        merchant: merchant.merchantKey, added: result.added, updated: result.updated, removed: result.removed, total: result.total, durationMs: result.durationMs,
      });
    } else {
      log.warn("merchant failed", { merchant: merchant.merchantKey, error: result.error });
    }
    return result;
  }
}
