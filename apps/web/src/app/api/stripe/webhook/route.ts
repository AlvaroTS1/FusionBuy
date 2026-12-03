/**
 * POST /api/stripe/webhook (Missão Final)
 * ÚNICO ponto que ativa/desativa o Fusion Shopping Passport™.
 * Endpoint oficial registrado na Stripe:
 *   https://fusionbuy.atssistemas.ia.br/api/stripe/webhook
 *
 * Segurança:
 *  - corpo BRUTO + stripe.webhooks.constructEvent com STRIPE_WEBHOOK_SECRET;
 *  - assinatura inválida/ausente → 400 (nada é processado);
 *  - replay do mesmo event.id → 200 sem efeito (idempotente);
 *  - o navegador não participa: nenhum parâmetro do cliente é lido aqui.
 */
import { NextResponse } from "next/server";
import { config } from "@/kernel/config";
import { logger } from "@/kernel/logger";
import { getStripe } from "@/engines/billing/billing";
import { processStripeEvent } from "@/engines/billing/stripe-events";
import { titan } from "@/lib/titan";

export const dynamic = "force-dynamic";

const log = logger.child("stripe-webhook");

export async function POST(req: Request) {
  const stripe = getStripe();
  const webhookSecret = config.payments.stripeWebhookSecret;
  if (!stripe || !webhookSecret) {
    log.warn("webhook chamado sem STRIPE_SECRET_KEY/STRIPE_WEBHOOK_SECRET configurados");
    return NextResponse.json({ error: "stripe não configurado" }, { status: 503 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "assinatura ausente" }, { status: 400 });
  }

  // Corpo BRUTO (nunca JSON.parse antes da verificação — a assinatura é do texto).
  const rawBody = await req.text();

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    log.warn("assinatura de webhook INVÁLIDA — rejeitado", { err: String(err) });
    await titan.relatar("security", "ALTO", "APOLO: webhook Stripe com assinatura inválida", { origem: titan.codigoIp(req) }, { agrupar: "stripe_sig" });
    return NextResponse.json({ error: "assinatura inválida" }, { status: 400 });
  }

  const result = processStripeEvent(event);
  return NextResponse.json({ received: true, handled: result.handled, replay: result.replay });
}
