/**
 * Connectors · Resiliência (Sprint 7)
 * Primitivas determinísticas e testáveis: retry com backoff, circuit breaker,
 * rate limiter (token bucket) e cache TTL. Relógio injetável para testes.
 */

export type Clock = () => number;
const defaultClock: Clock = () => Date.now();

/* ------------------------------- Retry -------------------------------- */
export interface RetryOptions {
  retries?: number;
  baseMs?: number;
  maxMs?: number;
  retryable?: (err: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  const base = opts.baseMs ?? 150;
  const max = opts.maxMs ?? 2000;
  const retryable = opts.retryable ?? (() => true);
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === retries || !retryable(err)) break;
      const backoff = Math.min(max, base * 2 ** attempt);
      const jitter = Math.floor(Math.random() * (backoff / 2));
      await sleep(backoff + jitter);
    }
  }
  throw lastErr;
}

/* --------------------------- Circuit Breaker -------------------------- */
export type BreakerState = "closed" | "open" | "half_open";

export class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;
  private _state: BreakerState = "closed";

  constructor(
    private readonly failureThreshold = 5,
    private readonly cooldownMs = 30_000,
    private readonly now: Clock = defaultClock,
  ) {}

  get state(): BreakerState {
    if (this._state === "open" && this.now() - this.openedAt >= this.cooldownMs) {
      this._state = "half_open";
    }
    return this._state;
  }

  async exec<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === "open") throw new Error("circuit_open");
    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess() {
    this.failures = 0;
    this._state = "closed";
  }

  private onFailure() {
    this.failures++;
    if (this.failures >= this.failureThreshold || this._state === "half_open") {
      this._state = "open";
      this.openedAt = this.now();
    }
  }
}

/* ----------------------------- Rate Limiter --------------------------- */
export class RateLimiter {
  private tokens: number;
  private last: number;

  constructor(
    private readonly ratePerSec: number,
    private readonly burst = ratePerSec,
    private readonly now: Clock = defaultClock,
  ) {
    this.tokens = burst;
    this.last = now();
  }

  private refill() {
    const t = this.now();
    const elapsed = (t - this.last) / 1000;
    this.tokens = Math.min(this.burst, this.tokens + elapsed * this.ratePerSec);
    this.last = t;
  }

  /** Consome 1 token se disponível. Retorna false quando estourou a cota. */
  tryRemove(): boolean {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }

  get available(): number {
    this.refill();
    return Math.floor(this.tokens);
  }
}

/* ------------------------------ TTL Cache ----------------------------- */
export class TtlCache<V> {
  private store = new Map<string, { value: V; expiresAt: number }>();

  constructor(
    private readonly ttlMs: number,
    private readonly now: Clock = defaultClock,
  ) {}

  get(key: string): V | undefined {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (this.now() >= hit.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: V): void {
    this.store.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  get size(): number {
    return this.store.size;
  }
}
