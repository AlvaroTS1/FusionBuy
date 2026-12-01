/**
 * Awin · Diagnóstico de autenticação (só leitura, NUNCA registra o segredo).
 *
 * Serve para decidir com prova, e não por suposição, se o AWIN_OAUTH_TOKEN
 * precisa ser trocado. Separa três causas: token inválido ou expirado, token
 * com espaço ou aspas na variável, e publisherId que não pertence ao token.
 * Registra só o formato (tamanho, espaços, aspas), o status HTTP e se o
 * publisher aparece entre as contas que o token enxerga.
 */
const BASE = "https://api.awin.com";

export interface AwinTokenShape {
  present: boolean;
  length: number;
  hasOuterWhitespace: boolean;
  hasQuotes: boolean;
  hasBearerPrefix: boolean;
}

export function describeTokenShape(raw: string | undefined): AwinTokenShape {
  const v = raw ?? "";
  const t = v.trim();
  return {
    present: v.length > 0,
    length: v.length,
    hasOuterWhitespace: v !== t,
    hasQuotes: /^["']|["']$/.test(t),
    hasBearerPrefix: /^bearer\s/i.test(t),
  };
}

export type AwinAuthVerdict =
  | "ok"
  | "token_invalid_or_expired"
  | "token_format_issue"
  | "publisher_mismatch"
  | "missing_credentials"
  | "network_error"
  | "inconclusive";

export interface AwinAuthDiagnosis {
  token: AwinTokenShape;
  publisherIdNumeric: boolean;
  accountsStatus: number | null;
  accountsCount: number | null;
  publisherVisibleToToken: boolean | null;
  programmesStatus: number | null;
  verdict: AwinAuthVerdict;
}

type Fetcher = (url: string, init: RequestInit) => Promise<{ status: number; json: () => Promise<unknown> }>;

export async function diagnoseAwinAuth(
  env: { token?: string; publisherId?: string } = { token: process.env.AWIN_OAUTH_TOKEN, publisherId: process.env.AWIN_PUBLISHER_ID },
  fetcher: Fetcher = (u, i) => fetch(u, i),
): Promise<AwinAuthDiagnosis> {
  const token = describeTokenShape(env.token);
  const publisherId = (env.publisherId ?? "").trim();
  const publisherIdNumeric = /^\d+$/.test(publisherId);
  const d: AwinAuthDiagnosis = {
    token, publisherIdNumeric, accountsStatus: null, accountsCount: null,
    publisherVisibleToToken: null, programmesStatus: null, verdict: "missing_credentials",
  };
  if (!token.present || !publisherIdNumeric) return d;

  // Usa o valor exatamente como o cliente usa hoje (sem trim), para reproduzir o 401.
  const headers = { Authorization: `Bearer ${env.token}` };
  try {
    const acc = await fetcher(`${BASE}/accounts`, { headers });
    d.accountsStatus = acc.status;
    if (acc.status === 200) {
      const body = (await acc.json()) as { accounts?: Array<{ accountId?: number }> } | null;
      const ids = (body?.accounts ?? []).map((a) => String(a.accountId));
      d.accountsCount = ids.length;
      d.publisherVisibleToToken = ids.includes(publisherId);
    }
    const prog = await fetcher(`${BASE}/publishers/${publisherId}/programmes?relationship=joined&countryCode=BR`, { headers });
    d.programmesStatus = prog.status;
  } catch {
    return { ...d, verdict: "network_error" };
  }

  const formatIssue = token.hasOuterWhitespace || token.hasQuotes || token.hasBearerPrefix;
  if (d.accountsStatus === 200 && d.programmesStatus === 200) d.verdict = "ok";
  else if (d.accountsStatus === 200 && d.publisherVisibleToToken === false) d.verdict = "publisher_mismatch";
  else if (d.accountsStatus === 401 && formatIssue) d.verdict = "token_format_issue";
  else if (d.accountsStatus === 401) d.verdict = "token_invalid_or_expired";
  else d.verdict = "inconclusive";
  return d;
}
