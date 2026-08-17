/**
 * Connectors · Mercado Livre OAuth (helpers puros, testáveis)
 * Login único (authorization_code) para obter o refresh_token que o
 * MercadoLivreConnector usa depois para renovar o access_token sozinho.
 */
const AUTH_BASE = "https://auth.mercadolivre.com.br/authorization";

export function buildMeliAuthorizeUrl(params: { clientId: string; redirectUri: string; state: string }): string {
  const q = new URLSearchParams({
    response_type: "code",
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    state: params.state,
  });
  return `${AUTH_BASE}?${q.toString()}`;
}

/** Deriva a redirect_uri a partir da origem da requisição (mesmo domínio, sempre). */
export function callbackRedirectUri(origin: string): string {
  return `${origin}/api/auth/mercadolivre/callback`;
}

export function randomState(): string {
  return (globalThis.crypto?.randomUUID?.() ?? `st-${Math.random().toString(36).slice(2)}`).replace(/-/g, "");
}
