/**
 * Feed Engine · Scheduler (Operação Feed Engine)
 * Serverless (Vercel) não tem processo persistente para um setInterval real —
 * uma função só existe durante a invocação. O mecanismo CORRETO nesta
 * plataforma é o Vercel Cron (vercel.json "crons"), que chama HTTP em
 * intervalos reais; este módulo só decide, de forma pura, quais merchants
 * JÁ PASSARAM do intervalo configurado (default 12h, troca via
 * FEED_SYNC_INTERVAL_HOURS) — o cron chama /api/feed/sync, que usa esta
 * função pra só re-sincronizar quem precisa (nunca martela a Awin à toa).
 */
import { feedConfig } from "./config";
import type { FeedMerchantState } from "./types";

const BACKOFF_BASE_MS = 10 * 60 * 1000; // 10min — 1ª retentativa logo após a falha
const BACKOFF_CAP_MS = 6 * 60 * 60 * 1000; // 6h — teto: nunca martela indefinidamente um merchant quebrado

/**
 * Orquestrador V2 — backoff exponencial por merchant (10min, 20min, 40min, ...
 * até o teto de 6h). Cada merchant tem seu PRÓPRIO retryCount — a falha de um
 * nunca afeta o agendamento de outro.
 */
export function computeBackoffMs(retryCount: number): number {
  return Math.min(BACKOFF_BASE_MS * 2 ** Math.max(0, retryCount), BACKOFF_CAP_MS);
}

export function isStale(state: FeedMerchantState, now = Date.now(), intervalHours = feedConfig.syncIntervalHours()): boolean {
  // Backoff em andamento: não tenta de novo antes de nextRetryAt, não importa o status.
  if (state.nextRetryAt && new Date(state.nextRetryAt).getTime() > now) return false;
  if (state.status === "idle" || state.status === "error") return true;
  if (!state.lastSyncAt) return true;
  const ageMs = now - new Date(state.lastSyncAt).getTime();
  return ageMs >= intervalHours * 60 * 60 * 1000;
}

export function selectDueMerchants(states: FeedMerchantState[], now = Date.now(), intervalHours = feedConfig.syncIntervalHours()): FeedMerchantState[] {
  return states.filter((s) => isStale(s, now, intervalHours));
}
