/**
 * Kernel · Event Bus (in-process)
 * Publicacao/assinatura desacoplada. Assincrono, nao bloqueia o publicador.
 * Simples de proposito — sem mensageria distribuida no MVP.
 */
import { logger } from "./logger";

export interface DomainEvent<T = unknown> {
  name: string;
  occurredAt: string;
  correlationId?: string;
  payload: T;
}

type Handler = (event: DomainEvent) => void | Promise<void>;

class EventBus {
  private handlers = new Map<string, Set<Handler>>();

  on(eventName: string, handler: Handler): () => void {
    if (!this.handlers.has(eventName)) this.handlers.set(eventName, new Set());
    this.handlers.get(eventName)!.add(handler);
    return () => this.handlers.get(eventName)?.delete(handler);
  }

  publish<T>(name: string, payload: T, correlationId?: string): void {
    const event: DomainEvent<T> = { name, occurredAt: new Date().toISOString(), correlationId, payload };
    const subs = this.handlers.get(name);
    if (!subs || subs.size === 0) return;
    // Fire-and-forget: falha de assinante nao derruba o publicador.
    for (const h of subs) {
      Promise.resolve()
        .then(() => h(event))
        .catch((err) => logger.error(`event handler failed for ${name}`, { err: String(err) }));
    }
  }
}

export const eventBus = new EventBus();
export type { EventBus };
