/**
 * Ranking Engine (Fase 5)
 * Ordenacao simples e explicavel: preco, avaliacao e popularidade.
 * Normaliza cada sinal para 0..1 e combina com pesos. Ranking NUNCA pesquisa.
 */
import { bestPrice, type Product } from "@/engines/product-index/types";

export type SortStrategy = "relevance" | "price_asc" | "rating" | "popularity";

export interface RankedProduct {
  product: Product;
  score: number;
  reason: string;
  /** Faixa de relevância (lib/relevance-ranking) — preenchida depois do rank(). */
  relevance?: { band: number; coverage: number; conflicts: string[]; matched: string[] };
}

const WEIGHTS = { price: 0.45, rating: 0.35, popularity: 0.2 };

function normalizeInverse(value: number, min: number, max: number): number {
  if (max === min) return 1;
  return 1 - (value - min) / (max - min); // menor = melhor
}

function normalize(value: number, min: number, max: number): number {
  if (max === min) return 1;
  return (value - min) / (max - min);
}

export function rank(products: Product[], strategy: SortStrategy = "relevance"): RankedProduct[] {
  if (products.length === 0) return [];

  const prices = products.map(bestPrice);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const ratings = products.map((p) => p.rating);
  const minR = Math.min(...ratings);
  const maxR = Math.max(...ratings);
  const pops = products.map((p) => p.popularity);
  const minPop = Math.min(...pops);
  const maxPop = Math.max(...pops);

  const scored = products.map((product) => {
    const price = bestPrice(product);
    const sPrice = normalizeInverse(price, minP, maxP);
    const sRating = normalize(product.rating, minR, maxR);
    const sPop = normalize(product.popularity, minPop, maxPop);
    const score = WEIGHTS.price * sPrice + WEIGHTS.rating * sRating + WEIGHTS.popularity * sPop;

    // Explicacao curta do porque deste item ranquear bem.
    const reasons: string[] = [];
    if (sPrice >= 0.75) reasons.push("melhor preço");
    if (product.rating >= 4.5) reasons.push(`nota ${product.rating.toFixed(1)}`);
    if (sPop >= 0.75) reasons.push("muito procurado");
    const reason = reasons.length ? reasons.join(" · ") : "boa relação custo-benefício";

    return { product, score, reason };
  });

  const byStrategy: Record<SortStrategy, (a: RankedProduct, b: RankedProduct) => number> = {
    relevance: (a, b) => b.score - a.score,
    price_asc: (a, b) => bestPrice(a.product) - bestPrice(b.product),
    rating: (a, b) => b.product.rating - a.product.rating,
    popularity: (a, b) => b.product.popularity - a.product.popularity,
  };

  return scored.sort(byStrategy[strategy]);
}
