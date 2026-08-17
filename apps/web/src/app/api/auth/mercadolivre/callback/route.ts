import { NextResponse } from "next/server";
import { config } from "@/kernel/config";
import { defaultHttp } from "@/engines/connectors/http";
import { callbackRedirectUri } from "@/engines/connectors/mercadolivre-oauth";
import { logger } from "@/kernel/logger";

export const dynamic = "force-dynamic";
const STATE_COOKIE = "meli_oauth_state";
const log = logger.child("meli-oauth");

/**
 * Escapa TODO valor dinâmico antes de interpolar no HTML — corrige XSS
 * refletido (Operação Fortaleza): `?error=<script>…` era refletido verbatim
 * numa resposta text/html na própria origem. Nada que venha da query, do
 * provedor externo ou de mensagens de erro entra cru na página.
 */
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function html(body: string, status = 200) {
  return new NextResponse(
    `<!doctype html><html><head><meta charset="utf-8"><title>Mercado Livre — Ativação</title>
      <style>body{font:15px system-ui;max-width:640px;margin:60px auto;padding:0 20px;line-height:1.5}
      code{background:#f0f0f3;padding:2px 6px;border-radius:4px;word-break:break-all}
      .box{background:#f7f7fb;border:1px solid #e2e2ea;border-radius:12px;padding:16px;margin:16px 0}
      .ok{color:#0a7d3a}.err{color:#c53030}</style></head>
      <body>${body}</body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

/**
 * Callback do login único do Mercado Livre. Troca o `code` por um refresh_token
 * e o EXIBE UMA ÚNICA VEZ na tela para você copiar para MELI_REFRESH_TOKEN na
 * Vercel. Nunca gravamos o token em log — só aparece aqui, no seu navegador.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");
  const savedState = req.headers.get("cookie")?.match(new RegExp(`${STATE_COOKIE}=([^;]+)`))?.[1];

  if (errorParam) {
    return html(`<h1 class="err">Autorização recusada</h1><p>O Mercado Livre retornou: <code>${esc(errorParam)}</code></p>`, 400);
  }
  if (!code) {
    return html(`<h1 class="err">Código ausente</h1><p>Nenhum <code>code</code> foi retornado pelo Mercado Livre.</p>`, 400);
  }
  if (!state || !savedState || state !== savedState) {
    return html(`<h1 class="err">Estado inválido</h1><p>Falha na verificação de segurança (state). Tente novamente pelo link de autorização.</p>`, 400);
  }

  try {
    const redirectUri = callbackRedirectUri(url.origin);
    const res = await defaultHttp.postForm<{ access_token: string; refresh_token?: string; expires_in: number }>(
      "https://api.mercadolibre.com/oauth/token",
      {
        grant_type: "authorization_code",
        client_id: config.connectors.meliClientId,
        client_secret: config.connectors.meliClientSecret,
        code,
        redirect_uri: redirectUri,
      },
    );

    if (!res.refresh_token) {
      return html(
        `<h1 class="err">Sem refresh_token</h1><p>O Mercado Livre não retornou um refresh_token. Verifique se o fluxo "Refresh Token" está habilitado nas permissões do app.</p>`,
        400,
      );
    }

    log.info("meli login concluído (token não registrado em log)");

    const out = html(`
      <h1 class="ok">✅ Mercado Livre conectado</h1>
      <p>Copie o valor abaixo e configure na Vercel como <code>MELI_REFRESH_TOKEN</code>, depois faça o redeploy.</p>
      <div class="box"><strong>MELI_REFRESH_TOKEN</strong><br><code>${esc(res.refresh_token)}</code></div>
      <p>Este token não fica salvo em nenhum log do servidor — copie agora. Após configurar na Vercel, o Mercado Livre passará a retornar produtos reais na busca.</p>
    `);
    out.cookies.delete(STATE_COOKIE);
    return out;
  } catch (err) {
    log.error("meli oauth exchange failed", { err: String(err) });
    return html(`<h1 class="err">Falha ao trocar o código por token</h1><p>${esc(String(err))}</p>`, 502);
  }
}
