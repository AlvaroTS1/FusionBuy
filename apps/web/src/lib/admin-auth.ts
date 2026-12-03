/**
 * Proteção de endpoints internos (diagnóstico 01/12/2026, Semana 1 item 6):
 * /api/connectors, /api/health e /api/link-engine expunham publicamente o
 * mapa de integrações (quais credenciais existem, estados, quotas).
 *
 * Aceita o MESMO segredo de admin já usado pelo Feed Engine
 * (FEED_ADMIN_SECRET), via header `x-admin-secret` ou `x-feed-admin-secret`.
 * Fail-closed: sem segredo configurado, ninguém passa.
 */
import { timingSafeEqual } from "crypto";
import { titan } from "./titan";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function isAdminRequest(req: Request): boolean {
  const secret = process.env.FEED_ADMIN_SECRET?.trim();
  if (!secret) return false;
  const provided = req.headers.get("x-admin-secret") ?? req.headers.get("x-feed-admin-secret");
  const ok = Boolean(provided) && safeEqual(provided!, secret);
  // TITAN: segredo de admin ERRADO (tentativa, não mera ausência) vira evento da sentinela APOLO
  if (provided && !ok) titan.relatarAoFundo("auth_fail", "MEDIO", "APOLO: segredo de admin incorreto", { rota: new URL(req.url).pathname, origem: titan.codigoIp(req) }, { agrupar: "admin_fail" });
  return ok;
}
