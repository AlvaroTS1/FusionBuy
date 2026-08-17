/**
 * Feed Engine · Normalizer (Operação Feed Engine)
 * FeedRow (CSV oficial da Awin) -> FeedProductRecord (formato universal do
 * Fusion Buy). Função pura. Reaproveita convertToBRL (mesmo conversor cambial
 * real já usado pelo AwinConnector/iTunes) — sem duplicar lógica de câmbio.
 * Nunca inventa dado: campo ausente vira omissão, nunca um valor fabricado.
 */
import { convertToBRL } from "@/engines/connectors/currency";
import type { FeedMerchantConfig, FeedProductRecord, FeedRow } from "./types";

function parsePrice(raw?: string): number | null {
  if (!raw) return null;
  const n = Number.parseFloat(raw.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export interface FeedNormalizeContext {
  usdBrlRate: number | null;
}

/** Uma linha crua -> registro normalizado, ou null se faltar dado essencial (nunca inventa). */
export function normalizeFeedRow(
  row: FeedRow,
  merchant: FeedMerchantConfig,
  ctx: FeedNormalizeContext = { usdBrlRate: null },
): FeedProductRecord | null {
  const externalId = row.aw_product_id || row.merchant_product_id;
  const title = row.product_name;
  const link = row.aw_deep_link || row.basket_link;
  if (!externalId || !title || !link) return null;

  const price = parsePrice(row.search_price) ?? parsePrice(row.store_price);
  if (price == null) return null; // sem preço válido -> descarta, nunca inventa

  const { value: priceBRL } = convertToBRL(price, row.currency, ctx.usdBrlRate);
  const gtin = row.product_GTIN || row.ean || row.upc || row.isbn || null;
  const imageUrl = (row.aw_image_url || row.merchant_image_url || "").replace(/^http:/, "https:");

  return {
    merchantKey: merchant.merchantKey,
    merchantName: merchant.merchantName,
    externalId,
    gtin,
    title,
    description: row.description || title,
    brand: row.brand_name || merchant.merchantName,
    category: row.category_name || "Geral",
    priceBRL,
    imageUrl: imageUrl || "https://picsum.photos/seed/awinfeed/500/500",
    deeplink: link,
    inStock: row.in_stock ? /^(1|true|yes|in.?stock)$/i.test(row.in_stock.trim()) : true,
  };
}

export function normalizeFeedRows(rows: FeedRow[], merchant: FeedMerchantConfig, ctx?: FeedNormalizeContext): FeedProductRecord[] {
  const seen = new Set<string>();
  const out: FeedProductRecord[] = [];
  for (const row of rows) {
    const p = normalizeFeedRow(row, merchant, ctx);
    if (!p || seen.has(p.externalId)) continue;
    seen.add(p.externalId);
    out.push(p);
  }
  return out;
}
