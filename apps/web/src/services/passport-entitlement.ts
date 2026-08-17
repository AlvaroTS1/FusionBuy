/**
 * Verificação server-side de Passport ativo — mesmo padrão de
 * /api/passport/status (nunca confia no cliente): sessão logada vence;
 * senão device id; consulta o store local (webhook) e, se a instância for
 * fria, a própria Stripe. Extraído aqui pra ser reaproveitado pelo Advisor
 * Engine sem duplicar a lógica nem tocar a rota de billing existente.
 */
import { auth } from "@/auth";
import { getStripe } from "@/engines/billing/billing";
import { getSubscription } from "@/engines/billing/subscription-store";

const DEVICE_ID_RE = /^[a-zA-Z0-9-]{8,64}$/;

async function resolveUserRef(deviceId: string | null): Promise<string | null> {
  const session = await auth().catch(() => null);
  const internalId = session?.user?.id;
  if (internalId) return internalId;
  if (deviceId && DEVICE_ID_RE.test(deviceId)) return `device:${deviceId}`;
  return null;
}

export async function isPassportActive(deviceId: string | null): Promise<boolean> {
  const userRef = await resolveUserRef(deviceId);
  if (!userRef) return false;

  const local = getSubscription(userRef);
  if (local) return local.status === "active";

  const stripe = getStripe();
  if (!stripe) return false;
  try {
    const found = await stripe.subscriptions.search({
      query: `metadata['userRef']:'${userRef.replace(/'/g, "")}' AND status:'active'`,
      limit: 1,
    });
    return found.data.length > 0;
  } catch {
    return false;
  }
}
