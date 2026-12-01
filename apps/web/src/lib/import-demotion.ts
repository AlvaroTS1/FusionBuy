/**
 * Import Demotion (Recuperação — Semana 1, item 1 do diagnóstico 01/12/2026)
 * Composição FINAL sobre a lista já ranqueada — mesmo padrão de
 * commercial-preference.ts/result-diversity.ts: nunca remove nada.
 *
 * Problema medido em produção: em 7 de 16 buscas o 1º resultado era um
 * anúncio do eBay EUA — sem comissão (não há campanha EPN) e com preço
 * convertido SEM frete nem imposto de importação, o que o faz "ganhar"
 * o ranking de preço de forma enganosa para o público brasileiro.
 *
 * Regra: partição ESTÁVEL — toda oferta doméstica (loja brasileira) vem
 * antes de qualquer importado; dentro de cada grupo a ordem decidida pelo
 * Ranking/Tier/Diversidade é preservada. Importados continuam visíveis
 * (quando não há nada nacional, são a única resposta), mas sempre
 * marcados com o aviso de frete/impostos.
 */
import type { RankedProduct } from "@/engines/ranking/ranking-engine";
import type { Product } from "@/engines/product-index/types";

/** Conectores cuja oferta é de loja FORA do Brasil (preço sem frete/importação). */
export const INTERNATIONAL_CONNECTORS = new Set(["ebay", "aliexpress"]);

export const IMPORT_NOTICE = "importado: preço sem frete e impostos de importação";

/** true quando NENHUMA oferta do produto é de loja nacional. */
export function isImportOnly(product: Product): boolean {
  return product.offers.length > 0 && product.offers.every((o) => INTERNATIONAL_CONNECTORS.has(o.connector));
}

export function demoteImports(ranked: RankedProduct[]): RankedProduct[] {
  const domestic: RankedProduct[] = [];
  const imports: RankedProduct[] = [];
  for (const r of ranked) {
    if (isImportOnly(r.product)) {
      imports.push(r.reason?.includes(IMPORT_NOTICE) ? r : { ...r, reason: r.reason ? `${r.reason} · ${IMPORT_NOTICE}` : IMPORT_NOTICE });
    } else {
      domestic.push(r);
    }
  }
  return [...domestic, ...imports];
}
