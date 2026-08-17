/**
 * Fusion Memory Engine · Repositórios (impl. sobre a porta MemoryStore)
 * Determinísticos; clock/id injetáveis para testes.
 */
import { bestOffer, bestPrice, type Product } from "@/engines/product-index/types";
import type {
  Collection,
  CollectionsRepository,
  FavoriteItem,
  FavoritesRepository,
  HistoryEntry,
  HistoryRepository,
  MemoryStore,
  Preferences,
  PreferencesRepository,
  SearchSource,
} from "./types";

export interface RepoDeps {
  now: () => string;
  id: () => string;
}

const defaultDeps: RepoDeps = {
  now: () => new Date().toISOString(),
  id: () => (globalThis.crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`),
};

const HISTORY_CAP = 100;
const VIEWED_CAP = 60;

export class HistoryRepo implements HistoryRepository {
  constructor(private readonly store: MemoryStore, private readonly d: RepoDeps = defaultDeps) {}
  add(query: string, source: SearchSource, resultCount: number): HistoryEntry {
    const s = this.store.load();
    const entry: HistoryEntry = { id: this.d.id(), query: query.trim(), source, resultCount, at: this.d.now() };
    s.history = [entry, ...s.history].slice(0, HISTORY_CAP);
    this.store.save(s);
    return entry;
  }
  list(): HistoryEntry[] {
    return this.store.load().history;
  }
  remove(id: string): void {
    const s = this.store.load();
    s.history = s.history.filter((h) => h.id !== id);
    this.store.save(s);
  }
  clear(): void {
    const s = this.store.load();
    s.history = [];
    this.store.save(s);
  }
}

export class FavoritesRepo implements FavoritesRepository {
  constructor(private readonly store: MemoryStore, private readonly d: RepoDeps = defaultDeps) {}
  add(product: Product): FavoriteItem {
    const s = this.store.load();
    const existing = s.favorites.find((f) => f.product.id === product.id);
    const offer = bestOffer(product);
    const item: FavoriteItem = {
      product,
      addedAt: existing?.addedAt ?? this.d.now(),
      lastPriceBRL: bestPrice(product),
      lastStore: offer?.store ?? null,
      lastImage: product.imageUrl,
      updatedAt: this.d.now(),
    };
    s.favorites = [item, ...s.favorites.filter((f) => f.product.id !== product.id)];
    this.store.save(s);
    return item;
  }
  remove(productId: string): void {
    const s = this.store.load();
    s.favorites = s.favorites.filter((f) => f.product.id !== productId);
    this.store.save(s);
  }
  has(productId: string): boolean {
    return this.store.load().favorites.some((f) => f.product.id === productId);
  }
  list(): FavoriteItem[] {
    return this.store.load().favorites;
  }
}

export class CollectionsRepo implements CollectionsRepository {
  constructor(private readonly store: MemoryStore, private readonly d: RepoDeps = defaultDeps) {}
  create(name: string, icon = "📦", note = ""): Collection {
    const s = this.store.load();
    const col: Collection = { id: this.d.id(), name: name.trim(), icon, note, productIds: [], createdAt: this.d.now(), updatedAt: this.d.now() };
    s.collections = [col, ...s.collections];
    this.store.save(s);
    return col;
  }
  remove(id: string): void {
    const s = this.store.load();
    s.collections = s.collections.filter((c) => c.id !== id);
    this.store.save(s);
  }
  addProduct(collectionId: string, productId: string): void {
    const s = this.store.load();
    s.collections = s.collections.map((c) =>
      c.id === collectionId && !c.productIds.includes(productId)
        ? { ...c, productIds: [...c.productIds, productId], updatedAt: this.d.now() }
        : c,
    );
    this.store.save(s);
  }
  removeProduct(collectionId: string, productId: string): void {
    const s = this.store.load();
    s.collections = s.collections.map((c) =>
      c.id === collectionId ? { ...c, productIds: c.productIds.filter((id) => id !== productId), updatedAt: this.d.now() } : c,
    );
    this.store.save(s);
  }
  list(): Collection[] {
    return this.store.load().collections;
  }
}

export class PreferencesRepo implements PreferencesRepository {
  constructor(private readonly store: MemoryStore, private readonly d: RepoDeps = defaultDeps) {}
  learn(product: Product, weight = 1): void {
    const s = this.store.load();
    const p: Preferences = { ...s.preferences, brands: { ...s.preferences.brands }, categories: { ...s.preferences.categories }, stores: { ...s.preferences.stores }, colors: { ...s.preferences.colors }, priceBand: { ...s.preferences.priceBand } };
    const bump = (m: Record<string, number>, k?: string | null) => {
      if (!k) return;
      m[k] = (m[k] ?? 0) + weight;
    };
    bump(p.brands, product.brand.name);
    bump(p.categories, product.category.name);
    bump(p.stores, bestOffer(product)?.store ?? null);
    const color = product.attributes["cor"] ?? product.attributes["Cor"];
    if (typeof color === "string") bump(p.colors, color);
    const price = bestPrice(product);
    if (Number.isFinite(price)) {
      p.priceBand.samples += 1;
      p.priceBand.sum += price;
      p.priceBand.min = p.priceBand.min == null ? price : Math.min(p.priceBand.min, price);
      p.priceBand.max = p.priceBand.max == null ? price : Math.max(p.priceBand.max, price);
    }
    if (bestOffer(product)?.freeShipping) p.freeShippingAffinity += weight;
    p.updatedAt = this.d.now();
    s.preferences = p;
    this.store.save(s);
  }
  get(): Preferences {
    return this.store.load().preferences;
  }
}

export function recordViewed(store: MemoryStore, productId: string): void {
  const s = store.load();
  s.viewed = [productId, ...s.viewed.filter((id) => id !== productId)].slice(0, VIEWED_CAP);
  store.save(s);
}

export function recordComparison(store: MemoryStore, productIds: string[]): void {
  if (productIds.length < 2) return;
  const s = store.load();
  s.comparisons = [productIds, ...s.comparisons].slice(0, 30);
  store.save(s);
}

export { defaultDeps };
