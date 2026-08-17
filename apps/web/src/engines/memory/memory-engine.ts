/**
 * Fusion Memory Engine (Sprint 11)
 * Fachada do motor de memória pessoal. Compõe os repositórios sobre um MemoryStore.
 * Salva automaticamente: pesquisas, favoritos, comparações, produtos vistos e
 * aprende preferências — sempre por contratos, sem acoplar aos outros motores.
 */
import type { Product } from "@/engines/product-index/types";
import { CollectionsRepo, FavoritesRepo, HistoryRepo, PreferencesRepo, recordComparison, recordViewed, type RepoDeps } from "./repositories";
import type { MemorySnapshot, MemoryStore, Preferences, SearchSource } from "./types";

export interface TopPreferences {
  brands: string[];
  categories: string[];
  stores: string[];
  colors: string[];
  avgPrice: number | null;
  priceRange: { min: number | null; max: number | null };
  prefersFreeShipping: boolean;
}

export interface MemoryStats {
  searches: number;
  favorites: number;
  collections: number;
  viewed: number;
  comparisons: number;
}

export class MemoryEngine {
  readonly history: HistoryRepo;
  readonly favorites: FavoritesRepo;
  readonly collections: CollectionsRepo;
  readonly preferences: PreferencesRepo;

  constructor(private readonly store: MemoryStore, deps?: RepoDeps) {
    this.history = new HistoryRepo(store, deps);
    this.favorites = new FavoritesRepo(store, deps);
    this.collections = new CollectionsRepo(store, deps);
    this.preferences = new PreferencesRepo(store, deps);
  }

  /** Registra uma pesquisa (texto/imagem/câmera). */
  recordSearch(query: string, source: SearchSource, resultCount: number) {
    return this.history.add(query, source, resultCount);
  }

  /** Favorita + aprende preferências a partir do produto. */
  favorite(product: Product) {
    const item = this.favorites.add(product);
    this.preferences.learn(product, 2);
    return item;
  }
  unfavorite(productId: string) {
    this.favorites.remove(productId);
  }

  /** Marca produto como visto + aprendizado leve. */
  view(product: Product) {
    recordViewed(this.store, product.id);
    this.preferences.learn(product, 1);
  }

  /** Registra uma comparação. */
  compare(productIds: string[]) {
    recordComparison(this.store, productIds);
  }

  snapshot(): MemorySnapshot {
    return this.store.load();
  }

  stats(): MemoryStats {
    const s = this.store.load();
    return {
      searches: s.history.length,
      favorites: s.favorites.length,
      collections: s.collections.length,
      viewed: s.viewed.length,
      comparisons: s.comparisons.length,
    };
  }

  /** Preferências resumidas — pronto para o Decision Engine consumir no futuro. */
  topPreferences(limit = 3): TopPreferences {
    const p: Preferences = this.preferences.get();
    const top = (m: Record<string, number>) =>
      Object.entries(m)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([k]) => k);
    const avg = p.priceBand.samples > 0 ? p.priceBand.sum / p.priceBand.samples : null;
    return {
      brands: top(p.brands),
      categories: top(p.categories),
      stores: top(p.stores),
      colors: top(p.colors),
      avgPrice: avg,
      priceRange: { min: p.priceBand.min, max: p.priceBand.max },
      prefersFreeShipping: p.freeShippingAffinity >= 3,
    };
  }
}
