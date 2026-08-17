/**
 * Billing · Processador de eventos Stripe (Missão Final)
 * Função PURA sobre o evento já verificado (a assinatura é validada na rota
 * com STRIPE_WEBHOOK_SECRET antes de chegar aqui) — separada da rota para
 * ser testável offline com eventos assinados pelo próprio SDK.
 *
 * Eventos tratados (exatamente os obrigatórios):
 *   checkout.session.completed      → ativa (pagamento aprovado)
 *   customer.subscription.created   → ativa (quando status ativo/trialing)
 *   customer.subscription.updated   → renovação mantém ativo; past_due/canceled desativa
 *   customer.subscription.deleted   → remove o Passport
 *
 * O userRef vem do metadata que NÓS colocamos no Checkout/subscription —
 * nunca do e-mail sozinho, nunca de input do navegador.
 */
import type Stripe from "stripe";
import { logger } from "@/kernel/logger";
import { markEventProcessed, upsertSubscription, type SubscriptionRecord } from "./subscription-store";

const log = logger.child("stripe");

/** Status Stripe que significam "Passport ativo". */
const ACTIVE_STATUSES = new Set<Stripe.Subscription.Status>(["active", "trialing"]);

export interface ProcessResult {
  handled: boolean;
  replay: boolean;
  record: SubscriptionRecord | null;
}

function userRefFromSubscription(sub: Stripe.Subscription): string | null {
  return sub.metadata?.userRef || null;
}

function applySubscription(sub: Stripe.Subscription): SubscriptionRecord | null {
  const userRef = userRefFromSubscription(sub);
  if (!userRef) {
    log.warn("subscription sem metadata.userRef — ignorada (não sabemos de quem é)", { subscriptionId: sub.id });
    return null;
  }
  const active = ACTIVE_STATUSES.has(sub.status);
  const periodEnd = sub.items.data[0]?.current_period_end ?? null;
  return upsertSubscription({
    userRef,
    status: active ? "active" : "inactive",
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null,
    stripeSubscriptionId: sub.id,
    currentPeriodEnd: periodEnd ? periodEnd * 1000 : null,
  });
}

export function processStripeEvent(event: Stripe.Event): ProcessResult {
  // Replay protection: o MESMO event.id nunca é processado duas vezes.
  if (markEventProcessed(event.id)) {
    log.info("evento replay ignorado", { eventId: event.id, type: event.type });
    return { handled: false, replay: true, record: null };
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      // Ativação SÓ com pagamento realmente aprovado.
      if (session.payment_status !== "paid" || session.mode !== "subscription") {
        log.info("checkout.session.completed sem pagamento aprovado — não ativa", {
          eventId: event.id, paymentStatus: session.payment_status, mode: session.mode,
        });
        return { handled: true, replay: false, record: null };
      }
      const userRef = session.metadata?.userRef || session.client_reference_id;
      if (!userRef) {
        log.warn("checkout sem userRef — não sabemos quem ativar", { eventId: event.id });
        return { handled: true, replay: false, record: null };
      }
      const record = upsertSubscription({
        userRef,
        status: "active",
        stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
        stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null,
        currentPeriodEnd: null, // o subscription.created/updated logo em seguida preenche
      });
      log.info("passport ATIVADO via checkout", { userRef, eventId: event.id });
      return { handled: true, replay: false, record };
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const record = applySubscription(event.data.object);
      if (record) {
        log.info(`passport ${record.status === "active" ? "ativo" : "DESATIVADO"} via ${event.type}`, {
          userRef: record.userRef, subStatus: event.data.object.status, eventId: event.id,
        });
      }
      return { handled: true, replay: false, record };
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const userRef = userRefFromSubscription(sub);
      if (!userRef) return { handled: true, replay: false, record: null };
      const record = upsertSubscription({
        userRef,
        status: "inactive",
        stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null,
        stripeSubscriptionId: sub.id,
        currentPeriodEnd: null,
      });
      log.info("passport REMOVIDO via subscription.deleted", { userRef, eventId: event.id });
      return { handled: true, replay: false, record };
    }

    default:
      // Evento fora da lista obrigatória: reconhecido (200) mas sem efeito.
      return { handled: false, replay: false, record: null };
  }
}
