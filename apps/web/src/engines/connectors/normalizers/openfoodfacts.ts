/**
 * Normalizer · Open Food Facts → Produto canonico (funcao pura, testavel)
 * OFF e uma base real e aberta (sem preco de loja). Serve de PROVA do pipeline.
 */
import type { Product } from "@/engines/product-index/types";

export interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  image_url?: string;
  image_front_url?: string;
  categories?: string;
  quantity?: string;
}

export interface OffSearchResponse {
  products?: OffProduct[];
}

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "") || "geral";
}

function firstOf(csv?: string): string | null {
  if (!csv) return null;
  const first = csv.split(",")[0]?.trim().replace(/^[a-z]{2}:/, "");
  return first || null;
}

export function normalizeOpenFoodFacts(payload: OffSearchResponse): Product[] {
  const items = payload.products ?? [];
  const seen = new Set<string>();
  const out: Product[] = [];

  for (const p of items) {
    const code = p.code?.trim();
    const title = (p.product_name || "").trim();
    if (!code || !title) continue; // sem nome/codigo -> descarta
    if (seen.has(code)) continue; // dedup dentro da fonte
    seen.add(code);

    const brandName = firstOf(p.brands) ?? "Sem marca";
    const categoryName = firstOf(p.categories) ?? "Alimentos";
    const image = p.image_front_url || p.image_url || "https://picsum.photos/seed/off/500/500";

    out.push({
      id: `off:${code}`,
      title,
      description: [brandName, categoryName].filter(Boolean).join(" · "),
      brand: { id: `off-b-${slug(brandName)}`, name: brandName, slug: slug(brandName) },
      category: { id: `off-c-${slug(categoryName)}`, name: categoryName, slug: slug(categoryName) },
      imageUrl: image,
      attributes: p.quantity ? { quantidade: p.quantity } : {},
      rating: 0,
      ratingCount: 0,
      popularity: 0,
      offers: [], // OFF nao fornece precos/ofertas de loja
    });
  }

  return out;
}
