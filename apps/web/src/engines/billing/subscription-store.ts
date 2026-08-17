/**
 * Billing · Subscription Store (Missão Final — Stripe)
 * Estado de assinatura do Fusion Shopping Passport™, escrito EXCLUSIVAMENTE
 * pelo webhook da Stripe (nunca pelo navegador). Chaveado por userRef —
 * o identificador interno do usuário logado (session.user.id) ou o device id
 * do convidado ("device:<uuid>").
 *
 * Idempotência em duas camadas:
 *  1) por EVENTO: cada event.id da Stripe é processado no máximo uma vez
 *     (replay do mesmo webhook não re-executa nada);
 *  2) por USUÁRIO: o registro é um upsert — reprocessar um estado igual não
 *     "duplica" ativação; só sobrescreve com o mesmo valor.
 *
 * Limitação honesta (serverless): este store é por instância de processo.
 * A FONTE DA VERDADE é a própria Stripe — /api/passport/status consulta a
 * Stripe quando o store local não conhece o usuário (instância fria).
 */

export type SubscriptionStatus = "active" | "inactive";

export interface SubscriptionRecord {
  userRef: string;
  status: SubscriptionStatus;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  /** Época (ms) do fim do período corrente — renovação empurra pra frente. */
  currentPeriodEnd: number | null;
  updatedAt: number;
}

const records = new Map<string, SubscriptionRecord>();
const processedEventIds = new Set<string>();
const MAX_PROCESSED_EVENTS = 5_000;

/** true se o evento JÁ foi processado (replay) — e o marca como visto. */
export function markEventProcessed(eventId: string): boolean {
  if (processedEventIds.has(eventId)) return true;
  processedEventIds.add(eventId);
  if (processedEventIds.size > MAX_PROCESSED_EVENTS) {
    // FIFO simples: descarta o mais antigo (Set preserva ordem de inserção).
    const first = processedEventIds.values().next().value;
    if (first) processedEventIds.delete(first);
  }
  return false;
}

export function upsertSubscription(rec: Omit<SubscriptionRecord, "updatedAt">): SubscriptionRecord {
  const full: SubscriptionRecord = { ...rec, updatedAt: Date.now() };
  records.set(rec.userRef, full);
  return full;
}

export function getSubscription(userRef: string): SubscriptionRecord | null {
  return records.get(userRef) ?? null;
}

/** Só para testes — nunca chamado em produção. */
export function _resetForTests(): void {
  records.clear();
  processedEventIds.clear();
}
