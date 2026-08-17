/**
 * GET /api/passport/plans (Polimento Absoluto)
 * Preços REAIS do Fusion Shopping Passport™, lidos da própria Stripe
 * (STRIPE_PRICE_BRL_MONTHLY / STRIPE_PRICE_BRL_YEARLY) — o modal nunca
 * mostra um valor que possa divergir do cobrado no checkout. Cache de 1h em
 * módulo (preço muda raramente; zero custo por visita). Sem chaves
 * configuradas responde nulls e a UI degrada com honestidade.
 */
import { NextResponse } from "next/server";
import { config } from "@/kernel/config";
import { logger } from "@/kernel/logger";
import { getStripe } from "@/engines/billing/billing";

export const dynamic = "force-dynamic";

const log = logger.child("passport-plans");
const TTL_MS = 60 * 60 * 1000;

export interface PlanInfo {
  amountBRL: number; // ex.: 19.9
  interval: "month" | "year";
}

let cache: { at: number; monthly: PlanInfo | null; yearly: PlanInfo | null } | null = null;

async function fetchPlan(priceId: string): Promise<PlanInfo | null> {
  const stripe = getStripe();
  if (!stripe || !priceId) return null;
  try {
    const price = await stripe.prices.retrieve(priceId);
    if (price.currency !== "brl" || typeof price.unit_amount !== "number" || !price.recurring) return null;
    return { amountBRL: price.unit_amount / 100, interval: price.recurring.interval as "month" | "year" };
  } catch (err) {
    log.warn("falha ao ler preço da Stripe", { err: String(err) });
    return null;
  }
}

export async function GET() {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    const [monthly, yearly] = await Promise.all([
      fetchPlan(config.payments.stripePriceMonthly),
      fetchPlan(config.payments.stripePriceYearly),
    ]);
    // Só cacheia quando obteve ALGO — falha transitória não congela nulls por 1h.
    if (monthly || yearly) cache = { at: Date.now(), monthly, yearly };
    else return NextResponse.json({ monthly: null, yearly: null });
  }
  return NextResponse.json({ monthly: cache.monthly, yearly: cache.yearly });
}
