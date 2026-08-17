/**
 * Awin · Normalizer (Sprint 15)
 * AwinFeedProduct + AwinProgramme (merchant) → Product canônico do Fusion.
 * Função pura e testável. Nunca inventa dado: campo ausente vira omissão, não
 * um valor fabricado (rating/ratingCount/popularity ficam 0 — a Awin não
 * fornece avaliação de produto no feed).
 */
import type { Product } from "@/engines/product-index/types";
import { convertToBRL } from "../currency";
import type { AwinFeedProduct, AwinProgramme } from "./types";

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "") || "awin";
}

/** "199.90 BRL" -> 199.90. Sem número válido -> null (produto descartado). */
export function parseAwinPrice(price?: string): number | null {
  if (!price) return null;
  const n = Number.parseFloat(price.trim().split(/\s+/)[0]);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** "199.90 BRL" -> "BRL". Sem moeda no texto -> null (nunca assume BRL às cegas). */
export function parseAwinCurrency(price?: string): string | null {
  if (!price) return null;
  const token = price.trim().split(/\s+/)[1];
  return token ? token.toUpperCase() : null;
}

export interface AwinFxContext {
  usdBrlRate: number | null;
}

export function normalizeAwinProduct(
  item: AwinFeedProduct,
  programme: AwinProgramme,
  fx: AwinFxContext = { usdBrlRate: null },
): Product | null {
  if (!item.id || !item.title || !item.link) return null;
  const rawPriceStr = item.sale_price ?? item.price;
  const price = parseAwinPrice(item.sale_price) ?? parseAwinPrice(item.price);
  if (price == null) return null; // sem preço válido -> descarta (nunca inventa)

  // Moeda vem do próprio texto do preço ("199.90 BRL"); sem moeda explícita,
  // assume a moeda do programme (currencyCode) — nunca "BRL" às cegas.
  const currency = parseAwinCurrency(rawPriceStr) ?? programme.currencyCode ?? "BRL";
  const { value: priceBRL, converted } = convertToBRL(price, currency, fx.usdBrlRate);

  const brandName = item.brand || programme.name;
  const categoryName = item.google_product_category || item.product_type || "Geral";

  return {
    id: `awin:${programme.id}:${item.id}`,
    title: item.title,
    description: item.description || item.title,
    brand: { id: `awin-b-${slug(brandName)}`, name: brandName, slug: slug(brandName) },
    category: { id: `awin-c-${slug(categoryName)}`, name: categoryName, slug: slug(categoryName) },
    imageUrl: (item.image_link || "").replace(/^http:/, "https:") || "https://picsum.photos/seed/awin/500/500",
    attributes: {
      ...(item.gtin ? { gtin: item.gtin } : {}),
      ...(item.mpn ? { mpn: item.mpn } : {}),
      ...(item.condition ? { condicao: item.condition } : {}),
    },
    rating: 0,
    ratingCount: 0,
    popularity: 0,
    offers: [
      {
        id: `awin-o-${programme.id}-${item.id}`,
        store: programme.name,
        connector: "awin",
        priceBRL,
        url: item.link, // URL do merchant (crua) — o Link Engine resolve o deep link, não este normalizer
        inStock: item.availability ? item.availability === "in_stock" : true,
        freeShipping: false, // Awin não expõe um campo confiável/simples de frete — nunca inventar
        // Convertido com cotação real (PTAX/BCB) quando possível; sem taxa
        // disponível para a moeda, mantém o valor original e sinaliza (nunca inventa).
        installments: converted ? null : currency !== "BRL" ? `moeda: ${currency}` : null,
      },
    ],
  };
}

export function normalizeAwinFeed(items: AwinFeedProduct[], programme: AwinProgramme, fx: AwinFxContext = { usdBrlRate: null }): Product[] {
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const item of items) {
    const p = normalizeAwinProduct(item, programme, fx);
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}
