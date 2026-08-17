/**
 * Fusion Memory Engine · Contratos (Sprint 11)
 * Motor NOVO e desacoplado. Não conversa diretamente com outros motores —
 * só recebe/expõe DTOs (o Product canônico é reutilizado como valor imutável).
 * Persistência via porta MemoryStore (in-memory, localStorage ou Prisma no futuro).
 */
import type { Product } from "@/engines/product-index/types";

export type SearchSource = "text" | "image" | "camera";

export interface HistoryEntry {
  id: string;
  query: string;
  source: SearchSource;
  resultCount: number;
  at: string; // ISO
}

export interface FavoriteItem {
  product: Product; // snapshot (loja/preço no momento do favorito)
  addedAt: string;
  lastPriceBRL: number;
  lastStore: string | null;
  lastImage: string;
  updatedAt: string;
}

export interface Collection {
  id: string;
  name: string;
  icon: string; // emoji
  note: string;
  productIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Preferences {
  brands: Record<string, number>;
  categories: Record<string, number>;
  stores: Record<string, number>;
  colors: Record<string, number>;
  priceBand: { min: number | null; max: number | null; samples: number; sum: number };
  freeShippingAffinity: number;
  updatedAt: string;
}

export interface MemorySnapshot {
  history: HistoryEntry[];
  favorites: FavoriteItem[];
  collections: Collection[];
  preferences: Preferences;
  viewed: string[]; // ids de produtos vistos (mais recentes primeiro)
  comparisons: string[][]; // grupos comparados
}

/** Porta de persistência — implementável por in-memory / localStorage / Prisma. */
export interface MemoryStore {
  load(): MemorySnapshot;
  save(snapshot: MemorySnapshot): void;
}

/** Contratos dos repositórios (Clean Architecture). */
export interface HistoryRepository {
  add(query: string, source: SearchSource, resultCount: number): HistoryEntry;
  list(): HistoryEntry[];
  remove(id: string): void;
  clear(): void;
}
export interface FavoritesRepository {
  add(product: Product): FavoriteItem;
  remove(productId: string): void;
  has(productId: string): boolean;
  list(): FavoriteItem[];
}
export interface CollectionsRepository {
  create(name: string, icon?: string, note?: string): Collection;
  remove(id: string): void;
  addProduct(collectionId: string, productId: string): void;
  removeProduct(collectionId: string, productId: string): void;
  list(): Collection[];
}
export interface PreferencesRepository {
  learn(product: Product, weight?: number): void;
  get(): Preferences;
}

export function emptySnapshot(): MemorySnapshot {
  return {
    history: [],
    favorites: [],
    collections: [],
    preferences: { brands: {}, categories: {}, stores: {}, colors: {}, priceBand: { min: null, max: null, samples: 0, sum: 0 }, freeShippingAffinity: 0, updatedAt: new Date(0).toISOString() },
    viewed: [],
    comparisons: [],
  };
}
