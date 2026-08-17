/**
 * Connectors · Assinatura de requisicoes (preparacao real das integracoes)
 * Algoritmos oficiais de assinatura para provedores que exigem requests assinados.
 * Funcoes puras e testaveis — a integracao final apenas monta a URL e chama.
 */
import { createHmac } from "crypto";

/**
 * Shopee Open Platform: base = partner_id + api_path + timestamp,
 * assinado com HMAC-SHA256(partner_key) em hex minusculo.
 */
export function signShopee(params: {
  partnerId: string;
  apiPath: string;
  timestamp: number;
  partnerKey: string;
}): string {
  const base = `${params.partnerId}${params.apiPath}${params.timestamp}`;
  return createHmac("sha256", params.partnerKey).update(base).digest("hex");
}

/**
 * AliExpress Open Platform (metodo sha256): concatena as chaves ordenadas com seus
 * valores, assina com HMAC-SHA256(app_secret) e devolve em HEX MAIUSCULO.
 */
export function signAliExpress(params: Record<string, string>, appSecret: string): string {
  const sorted = Object.keys(params).sort();
  const base = sorted.map((k) => `${k}${params[k]}`).join("");
  return createHmac("sha256", appSecret).update(base).digest("hex").toUpperCase();
}
