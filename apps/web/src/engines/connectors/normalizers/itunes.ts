/**
 * Normalizer · Apple iTunes Search API → Produto canônico (função pura, testável)
 * Mapeia resultados reais da loja Apple. Dedup por id. Sem preço numérico -> descarta.
 */
import type { Product } from "@/engines/product-index/types";

export interface ItunesItem {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  trackPrice?: number | null;
  collectionPrice?: number | null;
  currency?: string;
  trackViewUrl?: string;
  collectionViewUrl?: string;
}

export interface ItunesResponse {
  resultCount?: number;
  results?: ItunesItem[];
}

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "") || "apple";
}

function upscale(url: string): string {
  return url.replace(/\/\d+x\d+bb?\.(jpg|png)/i, "/600x600bb.$1");
}

export function normalizeItunes(payload: ItunesResponse): Product[] {
  const items = payload.results ?? [];
  const seen = new Set<string>();
  const out: Product[] = [];

  for (const it of items) {
    const externalId = it.trackId ?? it.collectionId ?? it.artistId;
    const title = it.trackName ?? it.collectionName;
    if (externalId == null || !title) continue;

    const price = typeof it.trackPrice === "number" ? it.trackPrice : typeof it.collectionPrice === "number" ? it.collectionPrice : null;
    if (price == null || price < 0) continue; // sem preço válido -> descarta (nunca inventa)

    const id = `apple:${externalId}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const brandName = it.artistName ?? "Apple";
    const categoryName = it.primaryGenreName ?? it.kind ?? "Mídia";
    const art = it.artworkUrl100 ?? it.artworkUrl60 ?? "";
    const url = it.trackViewUrl ?? it.collectionViewUrl ?? "https://www.apple.com";
    const currency = it.currency ?? "BRL";

    out.push({
      id,
      title,
      description: [it.artistName, categoryName].filter(Boolean).join(" · "),
      brand: { id: `apple-b-${slug(brandName)}`, name: brandName, slug: slug(brandName) },
      category: { id: `apple-c-${slug(categoryName)}`, name: categoryName, slug: slug(categoryName) },
      imageUrl: art ? upscale(art).replace(/^http:/, "https:") : "https://picsum.photos/seed/apple/500/500",
      attributes: it.kind ? { tipo: it.kind } : {},
      rating: 0,
      ratingCount: 0,
      popularity: 0,
      offers: [
        {
          id: `apple-o-${externalId}`,
          store: "Apple / iTunes",
          connector: "apple",
          priceBRL: price,
          url,
          inStock: true,
          freeShipping: false,
          installments: price === 0 ? "grátis" : currency !== "BRL" ? `moeda: ${currency}` : null,
        },
      ],
    });
  }
  return out;
}
