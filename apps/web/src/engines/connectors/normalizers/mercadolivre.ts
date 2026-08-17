/**
 * Normalizer · Mercado Livre → Produto canonico (funcao pura, testavel)
 * Mapeia a resposta de /sites/MLB/search para o modelo do Product Index.
 * Deduplica por id externo dentro da propria fonte.
 */
import type { Product } from "@/engines/product-index/types";

export interface MeliItem {
  id: string;
  title: string;
  price: number;
  currency_id?: string;
  thumbnail?: string;
  permalink?: string;
  available_quantity?: number;
  sold_quantity?: number;
  category_id?: string;
  shipping?: { free_shipping?: boolean };
  attributes?: Array<{ id?: string; name?: string; value_name?: string | null }>;
}

export interface MeliSearchResponse {
  results?: MeliItem[];
}

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "") || "geral";
}

function attr(item: MeliItem, name: RegExp): string | null {
  const found = item.attributes?.find((a) => (a.name ? name.test(a.name) : false) && a.value_name);
  return found?.value_name ?? null;
}

export function normalizeMercadoLivre(payload: MeliSearchResponse): Product[] {
  const items = payload.results ?? [];
  const seen = new Set<string>();
  const out: Product[] = [];

  for (const item of items) {
    if (!item?.id || !item.title || typeof item.price !== "number") continue; // dado incompleto -> descarta
    if (seen.has(item.id)) continue; // dedup dentro da fonte
    seen.add(item.id);

    const brandName = attr(item, /marca|brand/i) ?? "Mercado Livre";
    const categoryName = item.category_id ?? "Geral";
    const attributes: Record<string, string> = {};
    for (const a of item.attributes ?? []) {
      if (a.name && a.value_name) attributes[a.name] = a.value_name;
      if (Object.keys(attributes).length >= 6) break;
    }

    out.push({
      id: `ml:${item.id}`,
      title: item.title,
      description: item.title,
      brand: { id: `ml-b-${slug(brandName)}`, name: brandName, slug: slug(brandName) },
      category: { id: `ml-c-${slug(categoryName)}`, name: categoryName, slug: slug(categoryName) },
      imageUrl: (item.thumbnail ?? "").replace(/^http:/, "https:") || "https://picsum.photos/seed/ml/500/500",
      attributes,
      rating: 0,
      ratingCount: 0,
      popularity: Math.max(0, Math.min(100, item.sold_quantity ?? 0)),
      offers: [
        {
          id: `ml-o-${item.id}`,
          store: "Mercado Livre",
          connector: "mercadolivre",
          priceBRL: item.price,
          url: item.permalink ?? `https://www.mercadolivre.com.br/p/${item.id}`,
          inStock: (item.available_quantity ?? 0) > 0,
          freeShipping: Boolean(item.shipping?.free_shipping),
          installments: null,
        },
      ],
    });
  }

  return out;
}
