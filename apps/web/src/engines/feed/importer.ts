/**
 * Feed Engine · Importer (Operação Feed Engine)
 * Atualização INCREMENTAL: nunca apaga tudo e reimporta. Compara o feed novo
 * contra o que já está no store (por externalId — aw_product_id ou SKU do
 * merchant) e calcula só o necessário: novos, alterados (qualquer campo
 * relevante mudou) e removidos (existiam e sumiram do feed atual).
 */
import { createHash } from "node:crypto";
import type { FeedDiff, FeedProductStore } from "./store";
import type { FeedProductRecord } from "./types";

/**
 * Exportada (não só interna): registry.ts reaproveita o MESMO critério de
 * "mudou de verdade" no modo de importação em streaming (feeds grandes) —
 * nunca duplica a regra do que conta como alteração relevante.
 */
export function relevantlyEqual(a: FeedProductRecord, b: FeedProductRecord): boolean {
  return (
    a.title === b.title &&
    a.priceBRL === b.priceBRL &&
    a.imageUrl === b.imageUrl &&
    a.deeplink === b.deeplink &&
    a.inStock === b.inStock &&
    a.gtin === b.gtin &&
    a.brand === b.brand &&
    a.category === b.category
  );
}

/** Campos que contam como "mudou de verdade" (os mesmos de relevantlyEqual). */
export type FingerprintFields = Pick<FeedProductRecord, "title" | "priceBRL" | "imageUrl" | "deeplink" | "inStock" | "gtin" | "brand" | "category">;

/**
 * Impressão digital compacta (16 caracteres) dos campos relevantes. Permite
 * comparar o feed novo com o banco sem carregar as linhas inteiras (com
 * descrição) em memória: os feeds da Dafiti estouravam a memória da função
 * (01/12/2026). fingerprint(a) === fingerprint(b) equivale a relevantlyEqual(a, b).
 */
export function fingerprint(r: FingerprintFields): string {
  const parts = [r.title, String(r.priceBRL), r.imageUrl, r.deeplink, r.inStock ? "1" : "0", r.gtin ?? "\u0000", r.brand, r.category];
  return createHash("sha1").update(parts.join("\u0001")).digest("base64").slice(0, 16);
}

export function computeFeedDiff(current: FeedProductRecord[], incoming: FeedProductRecord[]): FeedDiff {
  const currentById = new Map(current.map((r) => [r.externalId, r]));
  const incomingIds = new Set(incoming.map((r) => r.externalId));

  const added: FeedProductRecord[] = [];
  const updated: FeedProductRecord[] = [];
  for (const r of incoming) {
    const prev = currentById.get(r.externalId);
    if (!prev) added.push(r);
    else if (!relevantlyEqual(prev, r)) updated.push(r);
  }
  const removedIds = current.filter((r) => !incomingIds.has(r.externalId)).map((r) => r.externalId);

  return { added, updated, removedIds };
}

export async function importFeed(store: FeedProductStore, merchantKey: string, incoming: FeedProductRecord[]): Promise<FeedDiff> {
  const current = await store.getByMerchant(merchantKey);
  const diff = computeFeedDiff(current, incoming);
  await store.applyDiff(merchantKey, diff);
  return diff;
}
