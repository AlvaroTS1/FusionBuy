/**
 * Fusion Commerce Link Engine™ · Cache (Sprint 13)
 * TTL cache dedicado — evita gerar o mesmo link (afiliado ou não) milhares de
 * vezes. Auto-contido (não reaproveita utilitários de outros motores) para
 * manter o Link Engine completamente desacoplado.
 */
import type { ResolvedLink } from "./types";

export type Clock = () => number;

export interface CacheStats {
  size: number;
  hits: number;
  misses: number;
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export class LinkCache {
  private store = new Map<string, { value: ResolvedLink; expiresAt: number }>();
  private hits = 0;
  private misses = 0;

  constructor(
    private readonly ttlMs: number = SIX_HOURS_MS,
    private readonly now: Clock = () => Date.now(),
  ) {}

  get(key: string): ResolvedLink | undefined {
    const hit = this.store.get(key);
    if (!hit) {
      this.misses++;
      return undefined;
    }
    if (this.now() >= hit.expiresAt) {
      this.store.delete(key);
      this.misses++;
      return undefined;
    }
    this.hits++;
    return hit.value;
  }

  set(key: string, value: ResolvedLink): void {
    this.store.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }

  stats(): CacheStats {
    return { size: this.store.size, hits: this.hits, misses: this.misses };
  }

  clear(): void {
    this.store.clear();
    this.hits = 0;
    this.misses = 0;
  }
}
