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
import { logger } from "@/kernel/logger";
import { parseCsvRecords } from "./csv-parser";
import { feedConfig } from "./config";
import type { FeedMerchantConfig } from "./types";

const LIST_BASE = "https://productdata.awin.com/datafeed/list/apikey";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1h — a lista de feeds muda raramente

interface FeedListEntry {
  advertiserId: number;
  advertiserName: string;
  feedId: string;
  /** "Joined"/"active" ou "Not Joined" — vazio quando a coluna não existe. */
  membershipStatus: string;
  /** Ex.: "BR" — vazio quando a coluna não existe. */
  primaryRegion: string;
  /** Colunas opcionais da lista (vazias/0 quando não existem). */
  feedName: string;
  language: string;
  products: number;
}

const log = logger.child("feed-discovery");

/**
 * Membership Status da lista de feeds. A doc só documenta o valor negativo
 * ("Not Joined"), então "aprovado" = qualquer status preenchido que NÃO seja
 * "not joined" e não indique pendência/recusa/suspensão.
 */
export function isJoinedStatus(status: string): boolean {
  const s = status.trim().toLowerCase();
  if (!s) return false;
  return !/not\s*joined|pending|rejected|declined|suspended|closed|notjoined/.test(s);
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
  const statusCol = findCol(header, "Membership Status");
  const regionCol = findCol(header, "Primary Region");
  const feedNameCol = findCol(header, "Feed Name");
  const languageCol = findCol(header, "Language");
  const productsCol = findCol(header, "No of products");
  if (idCol === -1 || nameCol === -1 || feedIdCol === -1) return [];

  const out: FeedListEntry[] = [];
  for (let i = 1; i < records.length; i++) {
    const row = records[i];
    if (row.length === 1 && row[0] === "") continue;
    const advertiserId = Number.parseInt(row[idCol] ?? "", 10);
    const advertiserName = row[nameCol]?.trim();
    const feedId = row[feedIdCol]?.trim();
    if (!Number.isFinite(advertiserId) || !advertiserName || !feedId) continue;
    out.push({
      advertiserId, advertiserName, feedId,
      membershipStatus: statusCol === -1 ? "" : (row[statusCol] ?? "").trim(),
      primaryRegion: regionCol === -1 ? "" : (row[regionCol] ?? "").trim(),
      feedName: feedNameCol === -1 ? "" : (row[feedNameCol] ?? "").trim(),
      language: languageCol === -1 ? "" : (row[languageCol] ?? "").trim(),
      products: productsCol === -1 ? 0 : Number.parseInt(row[productsCol] ?? "", 10) || 0,
    });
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
    const joined = await joinedAdvertiserIds().catch(() => new Set<number>());
    if (joined.size === 0) {
      // Publisher API sem resposta: registra a causa comprovada (nunca o segredo).
      const { diagnoseAwinAuth } = await import("@/engines/connectors/awin/auth-diagnostic");
      await diagnoseAwinAuth().then((d) => log.warn("awin auth diagnosis", { ...d })).catch(() => {});
    }
    const merchants = selectFeedMerchants(entries, joined);
    const watch = watchlistReport(entries);
    if (watch.length > 0) log.info("feed watchlist", { advertisers: watch });
    log.info("feed discovery", {
      feedListEntries: entries.length,
      joinedViaPublisherApi: joined.size,
      source: joined.size > 0 ? "publisher_api" : "membership_status_fallback",
      merchants: merchants.length,
    });
    cache = { at: Date.now(), merchants };
    return merchants;
  } catch (err) {
    log.warn("feed discovery failed", { error: err instanceof Error ? err.message : String(err) });
    return cache?.merchants ?? []; // nunca lança — busca do usuário nunca pode travar por isso
  }
}

/**
 * Lojas que o dono quer acompanhar (Expansão Multi-fonte): status de cada uma
 * na lista de feeds da Awin (aprovada/pendente/não inscrita, região, feeds).
 * Só leitura — vai para o log da sincronização; nada é solicitado/aceito.
 */
export const WATCHLIST = /aliexpress|kabum|magalu|magazine luiza|carrefour|casas bahia|ponto frio|extra\.com|americanas|submarino|samsung|dell|lenovo|acer|positivo|multilaser|centauro|netshoes|shopee/i;

type FeedDetail = { feedId: string; feedName: string; language: string; products: number };
type WatchEntry = { name: string; id: number; status: string; region: string; feeds: number; feedDetails?: FeedDetail[] };

/** Para lojas aprovadas, lista cada feed (nome, idioma, nº de produtos) — base para decidir quais importar. */
export function watchlistReport(entries: FeedListEntry[]): WatchEntry[] {
  const byId = new Map<number, WatchEntry>();
  for (const e of entries) {
    if (!WATCHLIST.test(e.advertiserName)) continue;
    let cur = byId.get(e.advertiserId);
    if (cur) cur.feeds++;
    else {
      cur = { name: e.advertiserName, id: e.advertiserId, status: e.membershipStatus || "?", region: e.primaryRegion || "?", feeds: 1 };
      byId.set(e.advertiserId, cur);
    }
    if (isJoinedStatus(e.membershipStatus)) {
      (cur.feedDetails ??= []).push({ feedId: e.feedId, feedName: e.feedName, language: e.language, products: e.products });
    }
  }
  return Array.from(byId.values());
}

/**
 * Função pura (testável): escolhe os feeds a sincronizar.
 *
 * - Aprovação: pela Publisher API (`joined`) quando ela responde; quando ela
 *   falha/volta vazia (ex.: AWIN_OAUTH_TOKEN expirado — causa real de 01/12/2026,
 *   que zerou a descoberta e congelou o catálogo), cai na coluna Membership
 *   Status da própria lista de feeds, restrita à região BR.
 * - TODOS os feeds de cada advertiser (antes só o 1º era baixado). O 1º feed
 *   mantém a merchantKey histórica (slug do nome) para não órfãr produtos já
 *   gravados; os seguintes ganham sufixo "-<feedId>".
 */
export function selectFeedMerchants(entries: FeedListEntry[], joined: Set<number>): FeedMerchantConfig[] {
  const usePublisherApi = joined.size > 0;
  const approved = (e: FeedListEntry) =>
    usePublisherApi
      ? joined.has(e.advertiserId)
      : isJoinedStatus(e.membershipStatus) && (e.primaryRegion === "" || e.primaryRegion.toUpperCase() === "BR");

  const seenFeeds = new Set<string>();
  const feedsPerAdvertiser = new Map<number, number>();
  const merchants: FeedMerchantConfig[] = [];
  for (const e of entries) {
    if (!approved(e) || seenFeeds.has(e.feedId)) continue;
    seenFeeds.add(e.feedId);
    const n = feedsPerAdvertiser.get(e.advertiserId) ?? 0;
    feedsPerAdvertiser.set(e.advertiserId, n + 1);
    const baseKey = slug(e.advertiserName);
    merchants.push({
      merchantKey: n === 0 ? baseKey : `${baseKey}-${e.feedId}`,
      merchantName: e.advertiserName,
      awinAdvertiserId: e.advertiserId,
      feedId: e.feedId,
    });
  }
  return merchants;
}

/** Só para testes. */
export function _resetDiscoveryCacheForTests(): void {
  cache = null;
}
