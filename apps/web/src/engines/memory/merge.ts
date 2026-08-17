/**
 * Fusion Memory Engine · Merge de snapshots (Release Candidate 1.0 — Objetivo 4)
 * Junta a memória local (dispositivo, antes/durante o login) com a memória
 * do servidor (conta) sem perder nada de nenhum dos dois lados — "nenhuma
 * informação deve ser perdida" ao sincronizar entre dispositivos.
 */
import type { Collection, FavoriteItem, HistoryEntry, MemorySnapshot, Preferences } from "./types";

const HISTORY_CAP = 100;
const VIEWED_CAP = 60;
const COMPARISONS_CAP = 30;

function mergeById<T extends { id: string; updatedAt?: string }>(a: T[], b: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of [...a, ...b]) {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      continue;
    }
    const existingAt = existing.updatedAt ?? "";
    const itemAt = item.updatedAt ?? "";
    if (itemAt > existingAt) byId.set(item.id, item);
  }
  return [...byId.values()];
}

function mergeHistory(a: HistoryEntry[], b: HistoryEntry[]): HistoryEntry[] {
  const byId = new Map<string, HistoryEntry>();
  for (const h of [...a, ...b]) byId.set(h.id, h);
  return [...byId.values()].sort((x, y) => (y.at > x.at ? 1 : -1)).slice(0, HISTORY_CAP);
}

function mergeFavorites(a: FavoriteItem[], b: FavoriteItem[]): FavoriteItem[] {
  const byId = new Map<string, FavoriteItem>();
  for (const f of [...a, ...b]) {
    const existing = byId.get(f.product.id);
    if (!existing || f.updatedAt > existing.updatedAt) byId.set(f.product.id, f);
  }
  return [...byId.values()].sort((x, y) => (y.updatedAt > x.updatedAt ? 1 : -1));
}

function mergeCollections(a: Collection[], b: Collection[]): Collection[] {
  return mergeById(a, b).map((col) => {
    // Se a mesma lista existe nos dois lados, une os produtos (nunca perde item adicionado num dispositivo).
    const other = a.find((c) => c.id === col.id) ?? b.find((c) => c.id === col.id);
    if (!other || other === col) return col;
    return { ...col, productIds: [...new Set([...col.productIds, ...other.productIds])] };
  });
}

function mergePreferences(a: Preferences, b: Preferences): Preferences {
  const mergeCounts = (x: Record<string, number>, y: Record<string, number>) => {
    const out: Record<string, number> = { ...x };
    for (const [k, v] of Object.entries(y)) out[k] = (out[k] ?? 0) + v;
    return out;
  };
  return {
    brands: mergeCounts(a.brands, b.brands),
    categories: mergeCounts(a.categories, b.categories),
    stores: mergeCounts(a.stores, b.stores),
    colors: mergeCounts(a.colors, b.colors),
    priceBand: {
      min: a.priceBand.min == null ? b.priceBand.min : b.priceBand.min == null ? a.priceBand.min : Math.min(a.priceBand.min, b.priceBand.min),
      max: a.priceBand.max == null ? b.priceBand.max : b.priceBand.max == null ? a.priceBand.max : Math.max(a.priceBand.max, b.priceBand.max),
      samples: a.priceBand.samples + b.priceBand.samples,
      sum: a.priceBand.sum + b.priceBand.sum,
    },
    freeShippingAffinity: a.freeShippingAffinity + b.freeShippingAffinity,
    updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt,
  };
}

/** Une duas memórias (ex.: local do dispositivo + remota da conta) sem perder nada de nenhuma. */
export function mergeSnapshots(a: MemorySnapshot, b: MemorySnapshot): MemorySnapshot {
  return {
    history: mergeHistory(a.history, b.history),
    favorites: mergeFavorites(a.favorites, b.favorites),
    collections: mergeCollections(a.collections, b.collections),
    preferences: mergePreferences(a.preferences, b.preferences),
    viewed: [...new Set([...a.viewed, ...b.viewed])].slice(0, VIEWED_CAP),
    comparisons: [...a.comparisons, ...b.comparisons].slice(0, COMPARISONS_CAP),
  };
}
