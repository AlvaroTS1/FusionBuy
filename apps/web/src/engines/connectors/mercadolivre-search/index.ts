/**
 * Mercado Livre Search Provider — atalho para a busca pública do Mercado
 * Livre, NUNCA um produto (sem preço, foto ou estoque inventados).
 *
 * Por que um atalho e não produtos (02/12/2026, ver
 * docs/INTEGRACAO_AFILIADOS_MERCADO_LIVRE.md):
 *  - O Programa de Afiliados e Criadores do ML não oferece API, feed nem
 *    exportação oficial para localizar produtos ou gerar links: os links
 *    oficiais saem da barra de afiliado, da Central ou do gerador do painel.
 *  - A API de desenvolvedor não pode alimentar um comparador multiloja sem
 *    autorização expressa do ML (Termos, cl. 2 e 5.2).
 *
 * Comissão: o link só ganha os parâmetros de afiliado pelo Link Engine
 * (provedor "mercadolivre"), que fica inerte até a atribuição ser comprovada
 * (MELI_AFFILIATE_VERIFIED=true). Até lá, monetized=false e o link é o da
 * busca pública, sem nenhum parâmetro de afiliado — nunca simulamos comissão.
 */
import { GenericLinkProvider } from "@/engines/link-engine/providers/generic-provider";
import { specById } from "@/engines/link-engine/providers/provider-catalog";

const SEARCH_BASE = "https://lista.mercadolivre.com.br/";
const MAX_QUERY_LENGTH = 80;

export interface MercadoLivreSearchMatch {
  /** Termo enviado à busca do ML (sem faixa de preço). */
  query: string;
  /** URL que o botão abre (com afiliado só se comprovado). */
  url: string;
  /** true só quando o Link Engine aplicou a etiqueta COMPROVADA. */
  monetized: boolean;
}

/**
 * Tira da frase o que é orçamento ("até R$ 500", "por menos de 300 reais",
 * "R$ 1.200"), que a busca do ML trataria como palavra e pioraria a
 * correspondência. Mantém modelo/números do produto ("tv 55 polegadas").
 */
export function mercadoLivreSearchTerms(text: string): string {
  return text
    .replace(/\b(at[eé]|abaixo de|por menos de|menos de|no m[aá]ximo|max(imo)?)\s*(r\$\s*)?\d[\d.,]*\s*(reais|mil)?/gi, " ")
    .replace(/r\$\s*\d[\d.,]*\s*(reais|mil)?/gi, " ")
    .replace(/\b\d[\d.,]*\s*reais\b/gi, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
}

/** Página de busca pública: lista.mercadolivre.com.br/<termos-com-hifen>. */
export function buildMercadoLivreSearchUrl(terms: string): string {
  const slug = terms.toLowerCase().split(/\s+/).filter(Boolean).map(encodeURIComponent).join("-");
  return SEARCH_BASE + slug;
}

/** Atalho para a busca; null quando não sobra termo de produto. */
export async function matchMercadoLivreSearch(
  text: string,
  provider: Pick<GenericLinkProvider, "resolve"> = new GenericLinkProvider(specById("mercadolivre")!),
): Promise<MercadoLivreSearchMatch | null> {
  const query = mercadoLivreSearchTerms(text);
  if (query.length < 2) return null;
  const plainUrl = buildMercadoLivreSearchUrl(query);
  const resolved = await provider.resolve(plainUrl).catch(() => null);
  const monetized = resolved?.affiliate === true;
  return { query, url: monetized ? resolved!.resolvedUrl : plainUrl, monetized };
}
