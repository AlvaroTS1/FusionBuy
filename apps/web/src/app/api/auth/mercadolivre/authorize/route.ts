import { NextResponse } from "next/server";
import { config } from "@/kernel/config";
import { buildMeliAuthorizeUrl, callbackRedirectUri, randomState } from "@/engines/connectors/mercadolivre-oauth";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "meli_oauth_state";

/**
 * Login único do Mercado Livre (Fase de ativação). Abra esta rota no navegador,
 * logado com a conta que autorizou o app, e você será redirecionado de volta
 * já com o refresh_token pronto para copiar para o ambiente da Vercel.
 */
export async function GET(req: Request) {
  if (!config.connectors.meliClientId) {
    return NextResponse.json({ error: "MELI_CLIENT_ID não configurado no ambiente." }, { status: 400 });
  }

  const origin = new URL(req.url).origin;
  const redirectUri = callbackRedirectUri(origin);
  const state = randomState();

  const url = buildMeliAuthorizeUrl({ clientId: config.connectors.meliClientId, redirectUri, state });

  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 300, path: "/" });
  return res;
}
