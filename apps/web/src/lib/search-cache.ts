/**
 * Cache global de busca (Sprint Apple — Objetivo 1)
 * Extensão pura do Search Engine — nenhuma linha de search-engine.ts é
 * tocada. TTL de 5 minutos por query canônica (keywords + categoria + marca +
 * faixa de preço): a mesma pesquisa feita por usuários diferentes na mesma
 * instância (warm lambda) não reconsulta os conectores duas vezes.
 * 100% transparente: nunca muda o resultado, só evita reconsultar quando o
 * MESMO resultado já foi calculado há pouco.
 *
 * Limitação honesta: o cache é por instância de processo (module-level Map).
 * Em serverless isso vale enquanto a lambda estiver "quente" — não é um cache
 * distribuído entre instâncias/regiões. Suficiente para o caso descrito
 * (usuário B pesquisa a mesma coisa segundos depois do usuário A).
 */
import { SearchEngine } from "@/engines/search/search-engine";
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import { logger } from "@/kernel/logger";

const log = logger.child("search-cache");
const TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
  at: number;
  products: Product[];
}

function canonicalKey(query: ProductQuery): string {
  return JSON.stringify({
    keywords: [...(query.keywords ?? [])].map((k) => k.toLowerCase().trim()).filter(Boolean).sort(),
    category: query.category ?? null,
    brand: query.brand ?? null,
    priceMin: query.priceMin ?? null,
    priceMax: query.priceMax ?? null,
  });
}

export class CachedSearchEngine extends SearchEngine {
  private readonly cache = new Map<string, CacheEntry>();

  async search(query: ProductQuery, correlationId?: string): Promise<Product[]> {
    const key = canonicalKey(query);
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) {
      log.info("cache hit", { correlationId, key });
      return hit.products.slice();
    }
    const products = await super.search(query, correlationId);
    this.cache.set(key, { at: Date.now(), products: products.slice() });
    return products;
  }
}
