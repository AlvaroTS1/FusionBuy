/**
 * Product Index · Repositorio em memoria (modo demo, sem banco)
 * Garante que o MVP roda e demonstra mesmo sem Postgres configurado.
 *
 * Sprint 6: o CASAMENTO passou a ser por TOKEN INTEIRO (word-boundary), via o
 * Intelligent Query Engine — acabou o contains()/substring inseguro. O modelo de
 * dados do Product Index NAO mudou; apenas o mecanismo de recuperacao evoluiu.
 */
import { SEED_PRODUCTS } from "@/data/seed-products";
import { canonicalTokens, overlap, tokenSet } from "@/engines/query/tokenizer";
import { bestPrice, type Product } from "./types";
import type { ProductQuery, ProductRepository } from "./repository";

/** Conjunto canonico de tokens de um produto (title + desc + marca + categoria + specs). */
function productTokens(p: Product): Set<string> {
  const text = [
    p.title,
    p.description,
    p.brand.name,
    p.category.name,
    Object.values(p.attributes).join(" "),
  ].join(" ");
  return tokenSet(text);
}

export class MemoryProductRepository implements ProductRepository {
  constructor(private readonly products: Product[] = SEED_PRODUCTS) {}

  async query(q: ProductQuery): Promise<Product[]> {
    // Canonicaliza as keywords (idempotente se ja vierem canonicas do Intent).
    const queryTokens = (q.keywords ?? []).flatMap((k) => canonicalTokens(k));
    const brandTokens = q.brand ? canonicalTokens(q.brand) : [];

    return this.products.filter((p) => {
      const pset = productTokens(p);

      // Marca: casamento por token inteiro (nunca substring).
      if (brandTokens.length > 0 && !brandTokens.some((t) => pset.has(t))) return false;

      // Preco.
      const price = bestPrice(p);
      if (q.priceMax != null && price > q.priceMax) return false;
      if (q.priceMin != null && price < q.priceMin) return false;

      // Termos: exige pelo menos 1 token da consulta presente no produto.
      if (queryTokens.length > 0 && overlap(queryTokens, pset) === 0) return false;

      return true;
    });
  }

  async byIds(ids: string[]): Promise<Product[]> {
    const set = new Set(ids);
    return this.products.filter((p) => set.has(p.id));
  }

  async count(): Promise<number> {
    return this.products.length;
  }
}
