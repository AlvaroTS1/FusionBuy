/**
 * GET /api/passport/status (Missão Final)
 * Veredito server-side sobre o Passport do usuário atual. O navegador NUNCA
 * decide — ele só exibe o que este endpoint responde.
 *
 * Identificação (nunca só e-mail):
 *  - logado  → session.user.id (identificador interno do NextAuth/banco);
 *  - convidado → "device:<uuid>" (o mesmo userRef enviado ao criar o checkout).
 *
 * Fonte da verdade: 1º o store alimentado pelo webhook (rápido); se a
 * instância for fria (serverless) e não conhecer o usuário, consulta a
 * PRÓPRIA STRIPE por metadata.userRef — mesmo nível de confiança do webhook,
 * zero confiança no cliente.
 */
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { logger } from "@/kernel/logger";
import { getStripe } from "@/engines/billing/billing";
import { getSubscription, upsertSubscription } from "@/engines/billing/subscription-store";

export const dynamic = "force-dynamic";

const log = logger.child("passport-status");

/** UUID/device id simples — impede userRef arbitrário tipo "admin" ou id de outro usuário logado. */
const DEVICE_ID_RE = /^[a-zA-Z0-9-]{8,64}$/;

async function resolveUserRef(req: Request): Promise<string | null> {
  const session = await auth().catch(() => null);
  const internalId = session?.user?.id;
  if (internalId) return internalId; // id interno SEMPRE vence o deviceId
  const deviceId = new URL(req.url).searchParams.get("deviceId");
  if (deviceId && DEVICE_ID_RE.test(deviceId)) return `device:${deviceId}`;
  return null;
}

export async function GET(req: Request) {
  const userRef = await resolveUserRef(req);
  if (!userRef) return NextResponse.json({ active: false, reason: "no_user" });

  // refresh=1 (retorno do checkout): pula o cache local e vai direto à Stripe —
  // o webhook pode ainda não ter chegado nesta instância.
  const forceRefresh = new URL(req.url).searchParams.get("refresh") === "1";

  // 1) Store local (escrito só pelo webhook).
  if (!forceRefresh) {
    const local = getSubscription(userRef);
    if (local) {
      return NextResponse.json({ active: local.status === "active", source: "webhook" });
    }
  }

  // 2) Instância fria (ou refresh): pergunta à própria Stripe (fonte da verdade).
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ active: false, source: "stripe_unconfigured" });
  try {
    const found = await stripe.subscriptions.search({
      query: `metadata['userRef']:'${userRef.replace(/'/g, "")}' AND status:'active'`,
      limit: 1,
    });
    const sub = found.data[0] ?? null;
    if (sub) {
      // Só o veredito POSITIVO é cacheado — negativo nunca (evitaria enxergar
      // uma ativação que acontecer segundos depois).
      upsertSubscription({
        userRef,
        status: "active",
        stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null,
        stripeSubscriptionId: sub.id,
        currentPeriodEnd: null,
      });
    }
    return NextResponse.json({ active: Boolean(sub), source: "stripe" });
  } catch (err) {
    log.warn("consulta à Stripe falhou — respondendo inativo (fail-closed)", { err: String(err) });
    return NextResponse.json({ active: false, source: "error" });
  }
}
