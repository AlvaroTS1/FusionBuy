/**
 * Search Engine (Fase 3)
 * Interface unica de busca. Agrega resultados de todos os conectores ativos,
 * deduplica por id e devolve a lista bruta (o Ranking ordena depois).
 */
import { eventBus } from "@/kernel/event-bus";
import type { ConnectorRegistry } from "@/engines/connectors/registry";
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";

export class SearchEngine {
  constructor(private readonly connectors: ConnectorRegistry) {}

  async search(query: ProductQuery, correlationId?: string): Promise<Product[]> {
    const active = this.connectors.active();

    // Consulta todos os conectores ativos em paralelo (resiliente a falhas).
    const results = await Promise.allSettled(active.map((c) => c.search(query)));

    const merged = new Map<string, Product>();
    for (const r of results) {
      if (r.status !== "fulfilled") continue;
      for (const p of r.value) {
        // Dedup por id: se ja existe, mantem o que tiver mais ofertas.
        const existing = merged.get(p.id);
        if (!existing || p.offers.length > existing.offers.length) merged.set(p.id, p);
      }
    }

    const products = Array.from(merged.values());
    eventBus.publish("search.executed", { query, count: products.length }, correlationId);
    return products;
  }
}
