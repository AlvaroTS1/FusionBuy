/**
 * Normalizer · eBay Browse API → Produto canônico (função pura, testável)
 * Mapeia item_summary para o modelo do Product Index. Dedup por itemId.
 *
 * Marca (Sprint Omega, Objetivo 1): NUNCA usa o nome do vendedor como marca.
 * Prioridade: campo brand do eBay -> marca reconhecida no título -> "eBay".
 * Isso evita que o Decision Engine elimine iPhones reais achando que a "marca"
 * é o vendedor "techdeals_99".
 */
import type { Product } from "@/engines/product-index/types";
import { convertToBRL } from "../currency";
import { detectBrand } from "@/engines/product-knowledge";

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export interface EbayItem {
  itemId: string;
  title: string;
  image?: { imageUrl?: string };
  additionalImages?: Array<{ imageUrl?: string }>;
  price?: { value?: string; currency?: string };
  seller?: { username?: string; feedbackPercentage?: string };
  itemWebUrl?: string;
  condition?: string;
  categories?: Array<{ categoryName?: string }>;
  brand?: string;
}

export interface EbaySearchResponse {
  itemSummaries?: EbayItem[];
}

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "") || "geral";
}

export interface EbayFxContext {
  usdBrlRate: number | null;
}

export function normalizeEbay(payload: EbaySearchResponse, fx: EbayFxContext = { usdBrlRate: null }): Product[] {
  const items = payload.itemSummaries ?? [];
  const seen = new Set<string>();
  const out: Product[] = [];

  for (const it of items) {
    if (!it?.itemId || !it.title) continue;
    if (seen.has(it.itemId)) continue;
    seen.add(it.itemId);

    const price = it.price?.value != null ? Number.parseFloat(it.price.value) : NaN;
    if (!Number.isFinite(price)) continue; // sem preço válido -> descarta

    // Marca REAL: campo oficial do eBay, senão marca reconhecida no título
    // (ex.: "Apple iPhone 16" -> apple). NUNCA o vendedor.
    const brandFromTitle = detectBrand(it.title.toLowerCase());
    const brandName = it.brand ?? (brandFromTitle ? titleCase(brandFromTitle) : "eBay");
    const categoryName = it.categories?.[0]?.categoryName ?? "Geral";
    const currency = it.price?.currency ?? "USD";
    const { value: priceBRL, converted } = convertToBRL(price, currency, fx.usdBrlRate);

    out.push({
      id: `ebay:${it.itemId}`,
      title: it.title,
      description: it.title,
      brand: { id: `ebay-b-${slug(brandName)}`, name: brandName, slug: slug(brandName) },
      category: { id: `ebay-c-${slug(categoryName)}`, name: categoryName, slug: slug(categoryName) },
      imageUrl: (it.image?.imageUrl ?? "").replace(/^http:/, "https:") || "https://picsum.photos/seed/ebay/500/500",
      attributes: it.condition ? { condicao: it.condition } : {},
      rating: 0,
      ratingCount: 0,
      popularity: 0,
      offers: [
        {
          id: `ebay-o-${it.itemId}`,
          store: "eBay",
          connector: "ebay",
          priceBRL,
          url: it.itemWebUrl ?? `https://www.ebay.com/itm/${it.itemId}`,
          inStock: true,
          freeShipping: false,
          // Convertido com cotação real (PTAX/BCB) quando possível; sem taxa
          // disponível, mantém o valor original e sinaliza a moeda (nunca inventa).
          installments: converted ? null : currency !== "BRL" ? `moeda: ${currency}` : null,
        },
      ],
    });
  }
  return out;
}
