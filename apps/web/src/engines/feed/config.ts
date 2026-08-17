/**
 * Feed Engine · Config (Operação Feed Engine)
 * Lê exclusivamente do ambiente. A API key de datafeed é DISTINTA do
 * AWIN_OAUTH_TOKEN (Publisher API) — confirmado na documentação oficial da
 * Awin: "a API key usada para acessar o feed é diferente da API key usada
 * para acessar a Publisher API". Nunca reaproveita o token antigo.
 *
 * Merchants em AWIN_FEEDS, formato "merchantKey:advertiserId:feedId:Nome com
 * Espaços", separados por ";" (nome é opcional — sem ele, deriva do key).
 * Ex.: "nike-br:17652:1001:Nike BR;adidas-br:79926:1002:Adidas BR"
 * Escala para centenas de merchants sem exigir uma env var por marca.
 */
import type { FeedMerchantConfig } from "./types";

function str(key: string, fallback = ""): string {
  const v = process.env[key];
  return v === undefined || v === "" ? fallback : v;
}

function humanize(key: string): string {
  return key.split("-").map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}

function parseMerchants(raw: string): FeedMerchantConfig[] {
  const out: FeedMerchantConfig[] = [];
  for (const entry of raw.split(";")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const [merchantKey, advertiserIdStr, feedId, ...nameParts] = trimmed.split(":");
    const awinAdvertiserId = Number.parseInt(advertiserIdStr ?? "", 10);
    if (!merchantKey || !feedId || !Number.isFinite(awinAdvertiserId)) continue;
    out.push({
      merchantKey,
      merchantName: nameParts.length > 0 ? nameParts.join(":") : humanize(merchantKey),
      awinAdvertiserId,
      feedId,
    });
  }
  return out;
}

export const feedConfig = {
  datafeedApiKey: () => str("AWIN_DATAFEED_API_KEY"),
  adminSecret: () => str("FEED_ADMIN_SECRET"),
  syncIntervalHours: () => {
    const n = Number.parseFloat(str("FEED_SYNC_INTERVAL_HOURS", "12"));
    return Number.isFinite(n) && n > 0 ? n : 12;
  },
  merchants: (): FeedMerchantConfig[] => parseMerchants(str("AWIN_FEEDS")),
  get hasCredentials(): boolean {
    return this.datafeedApiKey().length > 0;
  },
};
