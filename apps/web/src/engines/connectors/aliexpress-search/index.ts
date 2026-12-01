/**
 * AliExpress Search Provider — atalho de busca, NUNCA um produto.
 *
 * O anunciante "Aliexpress BR & LATAM" (Awin, id 18879) está aprovado, mas os
 * 20 feeds dele são em inglês, sem moeda declarada e sem nenhum feed do Brasil
 * (verificado em 01/12/2026) — por isso NÃO são importados. Em vez disso, a
 * busca do usuário vira um deeplink da Awin para a busca em português do
 * AliExpress: a comissão é rastreada pela Awin (awinaffid = publisher), sem
 * preço, foto ou estoque inventados. Não participa do ranking.
 *
 * Sem AWIN_PUBLISHER_ID o atalho não aparece: nunca mostramos um link do
 * AliExpress que não pague comissão.
 */
export const ALIEXPRESS_AWIN_MID = 18879;
const ALIEXPRESS_SEARCH_BASE = "https://pt.aliexpress.com/wholesale";
const AWIN_CREAD = "https://www.awin1.com/cread.php";
const MAX_QUERY_LENGTH = 100;

export interface AliExpressSearchMatch {
  query: string;
  affiliateUrl: string;
}

function publisherId(): string | null {
  const v = (process.env.AWIN_PUBLISHER_ID ?? "").trim();
  return /^\d+$/.test(v) ? v : null;
}

export function buildAliExpressSearchUrl(query: string): string {
  return `${ALIEXPRESS_SEARCH_BASE}?SearchText=${encodeURIComponent(query)}`;
}

export function buildAliExpressAffiliateUrl(query: string, publisher: string): string {
  const params = new URLSearchParams({
    awinmid: String(ALIEXPRESS_AWIN_MID),
    awinaffid: publisher,
    ued: buildAliExpressSearchUrl(query),
  });
  return `${AWIN_CREAD}?${params.toString()}`;
}

/** Atalho para a busca; null quando não há busca ou não há publisher Awin. */
export function matchAliExpressSearch(text: string, publisher: string | null = publisherId()): AliExpressSearchMatch | null {
  const query = text.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
  if (query.length < 2 || !publisher) return null;
  return { query, affiliateUrl: buildAliExpressAffiliateUrl(query, publisher) };
}
