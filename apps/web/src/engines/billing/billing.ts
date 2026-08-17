/**
 * Billing · Stripe real (Missão Final)
 * Cria a sessão de Checkout do Fusion Shopping Passport™ usando o SDK
 * OFICIAL da Stripe e SOMENTE os preços já existentes no dashboard
 * (STRIPE_PRICE_BRL_MONTHLY / STRIPE_PRICE_BRL_YEARLY) — nunca cria
 * produto/preço via API.
 *
 * O userRef (id interno do usuário logado ou device id do convidado) viaja
 * em client_reference_id + metadata da SESSÃO e da SUBSCRIPTION — é ele que
 * o webhook usa para saber QUEM ativar. O navegador nunca ativa nada:
 * o success_url só dispara uma VERIFICAÇÃO server-side no retorno.
 */
import Stripe from "stripe";
import { config } from "@/kernel/config";
import { features } from "@/kernel/feature-flags";
import { logger } from "@/kernel/logger";
import type { BillingPort, CheckoutOptions, CheckoutSession } from "./billing-port";

const log = logger.child("billing");

let stripeSingleton: Stripe | null = null;

/** Cliente Stripe (singleton). null quando STRIPE_SECRET_KEY não está configurada. */
export function getStripe(): Stripe | null {
  if (!config.payments.stripeKey) return null;
  if (!stripeSingleton) stripeSingleton = new Stripe(config.payments.stripeKey);
  return stripeSingleton;
}

function priceFor(interval: CheckoutOptions["interval"]): string {
  return interval === "yearly" ? config.payments.stripePriceYearly : config.payments.stripePriceMonthly;
}

export function getBilling(): BillingPort {
  const provider = config.payments.provider;
  const available = features.subscription;

  return {
    available,
    async createCheckout(userRef: string, options: CheckoutOptions): Promise<CheckoutSession> {
      const stripe = getStripe();
      const price = priceFor(options.interval);
      if (!available || !stripe || !price) {
        log.info("checkout indisponível", { available, hasStripe: Boolean(stripe), hasPrice: Boolean(price) });
        return { checkoutUrl: null, provider };
      }
      try {
        const session = await stripe.checkout.sessions.create({
          mode: "subscription",
          line_items: [{ price, quantity: 1 }],
          client_reference_id: userRef,
          customer_email: options.email || undefined,
          metadata: { userRef },
          subscription_data: { metadata: { userRef } },
          // O retorno ao app só dispara a VERIFICAÇÃO no servidor — a ativação
          // em si acontece exclusivamente no webhook.
          success_url: `${options.origin}/dashboard?passport=activated`,
          cancel_url: `${options.origin}/dashboard`,
          allow_promotion_codes: true,
        });
        log.info("checkout criado", { userRef, interval: options.interval, sessionId: session.id });
        return { checkoutUrl: session.url, provider };
      } catch (err) {
        log.error("falha ao criar checkout", { err: String(err) });
        return { checkoutUrl: null, provider };
      }
    },
  };
}
