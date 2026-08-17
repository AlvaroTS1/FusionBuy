"use client";

/**
 * Memory Client (Sprint 11)
 * Instância cliente do Fusion Memory Engine com persistência em localStorage
 * (modo convidado funcional). Pub-sub para reatividade. Rastreamento automático.
 * Nada de tokens/segredos aqui — apenas dados de produto do próprio usuário.
 */
import { useSyncExternalStore } from "react";
import { InMemoryStore } from "@/engines/memory/in-memory-store";
import { MemoryEngine } from "@/engines/memory/memory-engine";
import { mergeSnapshots } from "@/engines/memory/merge";
import { emptySnapshot, type MemorySnapshot, type MemoryStore, type SearchSource } from "@/engines/memory/types";
import { InMemoryAnalytics } from "@/engines/analytics/recorder";
import type { AnalyticsEvent } from "@/engines/analytics/events";
import { bestPrice, type Product } from "@/engines/product-index/types";

const KEY = "fusion.memory.v1";
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

class LocalStorageStore implements MemoryStore {
  load(): MemorySnapshot {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? { ...emptySnapshot(), ...(JSON.parse(raw) as MemorySnapshot) } : emptySnapshot();
    } catch {
      return emptySnapshot();
    }
  }
  save(snapshot: MemorySnapshot): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(snapshot));
    } catch {
      /* ignore quota */
    }
    notify();
  }
}

const store: MemoryStore = typeof window === "undefined" ? new InMemoryStore() : new LocalStorageStore();
export const memory = new MemoryEngine(store);
export const analytics = new InMemoryAnalytics();

/* ------------------------- API de alto nível ------------------------- */
export function track(event: AnalyticsEvent): void {
  analytics.record(event);
}

export function recordSearch(query: string, source: SearchSource, results: number): void {
  if (!query.trim()) return;
  memory.recordSearch(query, source, results);
  track({ type: "SearchPerformed", query, source, results });
  syncToServer();
}

export function favoriteProduct(product: Product): void {
  memory.favorite(product);
  track({ type: "FavoriteAdded", productId: product.id });
  syncToServer();
  // Alertas (Objetivo 9): favoritar já registra o acompanhamento de preço.
  // Sem sessão o servidor responde 401 e ignoramos — nunca bloqueia o favorito.
  const price = bestPrice(product);
  fetch("/api/alerts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId: product.id, kind: "price_drop", referencePriceBRL: Number.isFinite(price) ? price : null }),
  }).catch(() => {
    /* melhor esforço */
  });
}
export function unfavoriteProduct(productId: string): void {
  memory.unfavorite(productId);
  track({ type: "FavoriteRemoved", productId });
  syncToServer();
}
export function viewProduct(product: Product): void {
  memory.view(product);
  track({ type: "ProductViewed", productId: product.id });
  syncToServer();
}
export function startComparison(ids: string[]): void {
  memory.compare(ids);
  track({ type: "ComparisonStarted", productIds: ids });
  syncToServer();
}

/* --------------- Sincronização com o backend (Objetivos 3/4/10) ---------------
 * O localStorage continua sendo a fonte rápida (zero latência, funciona
 * offline/convidado). Estas funções são só o "espelho" durável: nunca
 * bloqueiam a UI, nunca lançam, e nunca rodam para convidado (o servidor
 * responde 401/"guest" e paramos ali mesmo). */
let syncTimer: ReturnType<typeof setTimeout> | null = null;

/** Envia a memória atual pro servidor, com debounce — best-effort, nunca lança. */
export function syncToServer(): void {
  if (typeof window === "undefined") return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    fetch("/api/memory/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ snapshot: memory.snapshot() }),
    }).catch(() => {
      /* melhor esforço — o localStorage já tem o dado, nada se perde */
    });
  }, 1500);
}

/**
 * Roda uma vez ao detectar sessão autenticada (login ou app aberto já
 * logado): busca a memória da conta, junta com a memória local do
 * dispositivo (Objetivo 4 — "nenhuma informação deve ser perdida") e
 * persiste o resultado localmente + de volta no servidor.
 */
export async function hydrateFromServer(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const res = await fetch("/api/memory/sync");
    if (!res.ok) return;
    const { snapshot } = (await res.json()) as { snapshot: MemorySnapshot | null };
    const local = memory.snapshot();
    const merged = snapshot ? mergeSnapshots(local, snapshot) : local;
    store.save(merged);
    syncToServer();
  } catch {
    /* sem servidor disponível, segue só com o local */
  }
}

/* --------------------------- Hook reativo --------------------------- */
let cachedRef: { snapshot: MemorySnapshot; raw: string } | null = null;

function getSnapshot(): MemorySnapshot {
  const s = memory.snapshot();
  const raw = JSON.stringify(s);
  // Estabiliza a referência para o useSyncExternalStore (evita loop de render).
  if (!cachedRef || cachedRef.raw !== raw) cachedRef = { snapshot: s, raw };
  return cachedRef.snapshot;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

// Referência ESTÁVEL (não uma função nova a cada chamada) — useSyncExternalStore
// exige que getServerSnapshot devolva sempre o mesmo valor, senão o React avisa
// de possível loop infinito de render (bug real encontrado em teste ao vivo
// desta Release Candidate).
const serverSnapshot = emptySnapshot();
function getServerSnapshot(): MemorySnapshot {
  return serverSnapshot;
}

export function useMemory(): MemorySnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
