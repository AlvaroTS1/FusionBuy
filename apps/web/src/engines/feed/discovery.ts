/**
 * Feed Engine · Discovery (Missão Omega — AWIN Oficial V1)
 * ZERO hardcode: nenhum merchant/feedId é digitado manualmente em lugar
 * nenhum. Descobre os feeds automaticamente combinando DUAS chamadas reais
 * já comprovadas contra a Awin:
 *
 *   1) GET productdata.awin.com/datafeed/list/apikey/{DATAFEED_KEY}
 *      -> CSV com TODOS os feeds visíveis pra essa key (inclui até
 *         advertisers "Not Joined" — confirmado na doc oficial). Traz
 *         Advertiser ID, Advertiser Name e Feed ID de cada um.
 *
 *   2) AwinConnector.programmes() (Publisher API, JÁ existente, NÃO
 *      alterado) -> lista de advertisers realmente APROVADOS pra este
 *      publisher (relationship=joined). Confirmado ao vivo na auditoria
 *      anterior: Nike BR/Samsung BR/Adidas BR, status "Active".
 *
 * Cruza (1) com (2) pelo Advertiser ID: só entra no Feed Engine quem está
 * genuinamente aprovado — nunca confia numa string de status adivinhada da
 * lista de feeds (a doc só documenta o valor negativo "Not Joined", nunca
 * confirma o valor positivo). O downloader.ts (buildFeedUrl) continua
 * INTOCADO: aqui só descobrimos o feedId; quem monta a URL final é o mesmo
 * código de sempre.
 */
import { parseCsvRecords } from "./csv-parser";
import { feedConfig } from "./config";
import type { FeedMerchantConfig } from "./types";

const LIST_BASE = "https://productdata.awin.com/datafeed/list/apikey";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1h — a lista de feeds muda raramente

interface FeedListEntry {
  advertiserId: number;
  advertiserName: string;
  feedId: string;
}

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "") || "merchant";
}

function findCol(header: string[], name: string): number {
  return header.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
}

/** Parseia o CSV da lista de feeds. Função pura — testável sem rede. */
export function parseFeedListCsv(text: string): FeedListEntry[] {
  const records = parseCsvRecords(text);
  if (records.length === 0) return [];
  const header = records[0];
  const idCol = findCol(header, "Advertiser ID");
  const nameCol = findCol(header, "Advertiser Name");
  const feedIdCol = findCol(header, "Feed ID");
  if (idCol === -1 || nameCol === -1 || feedIdCol === -1) return [];

  const out: FeedListEntry[] = [];
  for (let i = 1; i < records.length; i++) {
    const row = records[i];
    if (row.length === 1 && row[0] === "") continue;
    const advertiserId = Number.parseInt(row[idCol] ?? "", 10);
    const advertiserName = row[nameCol]?.trim();
    const feedId = row[feedIdCol]?.trim();
    if (!Number.isFinite(advertiserId) || !advertiserName || !feedId) continue;
    out.push({ advertiserId, advertiserName, feedId });
  }
  return out;
}

/** IDs de advertiser realmente aprovados — reaproveita o AwinConnector já existente (read-only, não alterado). */
async function joinedAdvertiserIds(): Promise<Set<number>> {
  // Import dinâmico: evita ciclo de import entre kernel/container e engines/feed.
  const { getContainer } = require("@/kernel/container");
  const awin = getContainer().connectors.awinConnector();
  const programmes = await awin.programmes();
  return new Set(programmes.map((p: { id: number }) => p.id));
}

let cache: { at: number; merchants: FeedMerchantConfig[] } | null = null;

/** Descoberta completa: lista de feeds ∩ advertisers aprovados. Nunca lança. */
export async function discoverFeedMerchants(): Promise<FeedMerchantConfig[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.merchants;
  if (!feedConfig.hasCredentials) return [];

  try {
    const res = await fetch(`${LIST_BASE}/${feedConfig.datafeedApiKey()}`);
    if (!res.ok) return cache?.merchants ?? [];
    const text = await res.text();
    const entries = parseFeedListCsv(text);
    const joined = await joinedAdvertiserIds();

    const seen = new Set<number>();
    const merchants: FeedMerchantConfig[] = [];
    for (const e of entries) {
      if (!joined.has(e.advertiserId) || seen.has(e.advertiserId)) continue;
      seen.add(e.advertiserId);
      merchants.push({
        merchantKey: slug(e.advertiserName),
        merchantName: e.advertiserName,
        awinAdvertiserId: e.advertiserId,
        feedId: e.feedId,
      });
    }
    cache = { at: Date.now(), merchants };
    return merchants;
  } catch {
    return cache?.merchants ?? []; // nunca lança — busca do usuário nunca pode travar por isso
  }
}

/** Só para testes. */
export function _resetDiscoveryCacheForTests(): void {
  cache = null;
}
