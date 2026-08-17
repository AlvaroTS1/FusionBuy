"use client";

/**
 * Fusion Shopping Passport™ · Status do plano (Missão Final — Stripe)
 * O NAVEGADOR NUNCA ATIVA O PASSPORT. A ativação acontece exclusivamente no
 * webhook da Stripe (/api/stripe/webhook); aqui o cliente apenas PERGUNTA ao
 * servidor (/api/passport/status) e cacheia o veredito no localStorage para
 * pintura instantânea. O retorno do checkout (?passport=activated) só dispara
 * uma verificação forçada — se a Stripe não confirmar, nada liga.
 */
import { useSyncExternalStore } from "react";
import { getDeviceId } from "@/lib/device-id";

const KEY = "fusion.passport.v1";
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Cache local do último veredito do SERVIDOR — nunca é a fonte da verdade. */
export function isPassportActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(KEY) === "active";
  } catch {
    return false;
  }
}

function setCache(active: boolean): void {
  try {
    if (active) localStorage.setItem(KEY, "active");
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  notify();
}

/**
 * Pergunta ao servidor se o Passport está ativo e atualiza o cache.
 * force=true (retorno do checkout) pula caches e consulta a Stripe direto.
 * Nunca lança; em falha de rede mantém o último veredito conhecido.
 */
export async function refreshPassportStatus(opts?: { force?: boolean }): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams({ deviceId: getDeviceId() });
    if (opts?.force) params.set("refresh", "1");
    const res = await fetch(`/api/passport/status?${params.toString()}`);
    if (!res.ok) return isPassportActive();
    const { active } = (await res.json()) as { active: boolean };
    setCache(Boolean(active));
    return Boolean(active);
  } catch {
    return isPassportActive();
  }
}

/**
 * Captura o retorno do checkout (?passport=activated): limpa a URL e dispara
 * a verificação FORÇADA no servidor. O parâmetro em si não ativa nada —
 * qualquer um pode digitá-lo na URL e o resultado será o que a Stripe disser.
 */
export function capturePassportActivation(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    const cameFromCheckout = url.searchParams.get("passport") === "activated";
    if (cameFromCheckout) {
      url.searchParams.delete("passport");
      window.history.replaceState({}, "", url.toString());
    }
    void refreshPassportStatus({ force: cameFromCheckout });
  } catch {
    /* ignore */
  }
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const getServerSnapshot = () => false;

/** Hook reativo — reflete o último veredito do servidor. */
export function usePassport(): boolean {
  return useSyncExternalStore(subscribe, isPassportActive, getServerSnapshot);
}
