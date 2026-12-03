/**
 * Rate limiting leve, por instância (Operação Fortaleza).
 *
 * Evidência da auditoria: nenhum endpoint tinha limite; com FEATURE_LLM=on em
 * produção, /api/shopping-intelligence/enrich e /api/decision chamam a OpenAI
 * sem autenticação — um atacante em laço queima tokens (custo/DoS financeiro),
 * e /api/search queima a quota do eBay. Sem Vercel KV/Redis, um limitador
 * distribuído perfeito não é possível; este é um controle por instância que
 * eleva muito a barreira contra abuso de uma única origem (um atacante que
 * martela cai repetidamente na mesma instância quente).
 *
 * Janela fixa. Map limitado (evicção de expirados) — o próprio limitador
 * nunca cresce sem limite (isso seria outro DoS). Fail-open: em qualquer erro
 * interno, nunca derruba uma requisição legítima.
 */
import { NextResponse } from "next/server";
import { titan } from "./titan";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 20_000;

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") || "unknown";
}

export interface RateLimitResult {
  ok: boolean;
  retryAfterSec: number;
}

/**
 * @param bucketName identificador lógico do endpoint (ex.: "search", "llm")
 * @param limit requisições permitidas por janela
 * @param windowSec tamanho da janela em segundos
 */
export function rateLimit(req: Request, bucketName: string, limit: number, windowSec: number): RateLimitResult {
  try {
    const now = Date.now();
    const key = `${bucketName}:${clientIp(req)}`;
    let b = buckets.get(key);

    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + windowSec * 1000 };
      buckets.set(key, b);
      // Limpeza oportunista quando o Map cresce: descarta expirados.
      if (buckets.size > MAX_KEYS) {
        for (const [k, v] of buckets) if (now >= v.resetAt) buckets.delete(k);
      }
    }

    b.count += 1;
    if (b.count > limit) {
      // TITAN: só no 1º excesso da janela (o relatar ainda agrupa por 60 s)
      if (b.count === limit + 1) titan.relatarAoFundo("rate_limit", "BAIXO", `APOLO: limite excedido (${bucketName})`, { balde: bucketName, limite: limit, janela_s: windowSec, origem: titan.codigoIp(req) }, { agrupar: "rl:" + bucketName });
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)) };
    }
    return { ok: true, retryAfterSec: 0 };
  } catch {
    return { ok: true, retryAfterSec: 0 }; // fail-open — segurança nunca quebra a UX legítima
  }
}

/** Resposta 429 padrão com Retry-After. */
export function tooManyRequests(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Muitas requisições. Tente novamente em instantes." } },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}
