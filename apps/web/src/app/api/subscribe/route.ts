import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getBilling } from "@/engines/billing/billing";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// deviceId: UUID gerado pelo próprio app (lib/device-id) — formato estrito.
const BodySchema = z.object({
  interval: z.enum(["monthly", "yearly"]).default("monthly"),
  deviceId: z.string().regex(/^[a-zA-Z0-9-]{8,64}$/).optional(),
});

export async function POST(req: Request) {
  // Anti-abuso (Operação Fortaleza): cada chamada cria uma sessão de checkout
  // na Stripe — sem limite, dá pra inundar a conta Stripe de sessões.
  const rl = rateLimit(req, "subscribe", 10, 60);
  if (!rl.ok) return tooManyRequests(rl.retryAfterSec);

  const body = BodySchema.parse(await req.json().catch(() => ({})));

  // Identificação (Missão Final): id INTERNO da sessão Google quando logado
  // (nunca só o e-mail); convidado usa o device id. O userRef viaja no
  // metadata do checkout e é o que o webhook usa para ativar.
  const session = await auth().catch(() => null);
  const internalId = session?.user?.id || null;
  const userRef = internalId ?? (body.deviceId ? `device:${body.deviceId}` : "anonymous");

  const origin = new URL(req.url).origin;
  const billing = getBilling();
  const checkout = await billing.createCheckout(userRef, {
    interval: body.interval,
    origin,
    email: session?.user?.email ?? null,
  });

  return NextResponse.json({
    plan: "fusion-shopping-passport",
    interval: body.interval,
    provider: checkout.provider,
    checkoutUrl: checkout.checkoutUrl,
  });
}
