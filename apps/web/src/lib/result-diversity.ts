/**
 * Result Diversity + Dedup (Reconstrução do Motor de Busca — Regras 18/19)
 * Composição sobre a saída do Ranking Engine — mesmo padrão de
 * commercial-preference.ts/semantic-relevance.ts: nunca reordena a lógica de
 * relevância em si, só resolve dois problemas de APRESENTAÇÃO:
 *
 *   1) Duplicata óbvia: mesmo merchant + título normalizado + preço igual —
 *      quase sempre a mesma linha do feed reaparecendo (ou uma paginação
 *      esquisita do conector), não uma variante legítima. Mantém a primeira
 *      ocorrência (a de score mais alto, já que a lista chega ordenada).
 *   2) Diversidade por merchant: evita que um merchant sozinho ocupe todas
 *      as primeiras posições quando existem alternativas relevantes de
 *      outros merchants mais abaixo — NUNCA descarta nada, só reordena de
 *      forma estável (excedente vai pro final, na mesma ordem relativa).
 */
import type { RankedProduct } from "@/engines/ranking/ranking-engine";
import { deaccentLower } from "@/engines/query/normalize";
import { normalizeGtin } from "@/engines/price-integrity/identity";

const MAX_PER_MERCHANT_HEAD = 6;

/**
 * Chave de duplicata: loja + título normalizado (sem acento, pontuação nem
 * espaços extras). O PREÇO saiu da chave (diagnóstico 01/12/2026): em "air
 * fryer", 63 de 145 resultados repetiam título — o mesmo anúncio vindo de
 * vendedores/paginações com centavos diferentes. Mesma loja + mesmo título é
 * o mesmo produto para o usuário; fica a 1ª ocorrência (a mais bem ranqueada).
 */
function normalizedTitleKey(r: RankedProduct): string {
  const store = deaccentLower(r.product.offers[0]?.store ?? "").trim();
  const title = deaccentLower(r.product.title).replace(/[^a-z0-9]+/g, " ").trim();
  return `${store}::${title}`;
}

/** Remove duplicata (mesma loja + título normalizado) — mantém a 1ª ocorrência (score mais alto). */
export function dedupeByStoreTitlePrice(results: RankedProduct[]): RankedProduct[] {
  const seen = new Set<string>();
  const out: RankedProduct[] = [];
  for (const r of results) {
    const key = normalizedTitleKey(r);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/**
 * Garante que os primeiros `MAX_PER_MERCHANT_HEAD` resultados de um mesmo
 * merchant não monopolizem o topo — o excedente é adiado (nunca descartado)
 * pro final da lista, preservando a ordem relativa entre si e sem tocar na
 * ordem relativa dos outros merchants.
 */
export function diversifyByMerchant(results: RankedProduct[], maxPerMerchantHead = MAX_PER_MERCHANT_HEAD): RankedProduct[] {
  const perStoreCount = new Map<string, number>();
  const head: RankedProduct[] = [];
  const overflow: RankedProduct[] = [];
  for (const r of results) {
    const store = r.product.offers[0]?.store ?? "?";
    const count = perStoreCount.get(store) ?? 0;
    if (count < maxPerMerchantHead) {
      head.push(r);
      perStoreCount.set(store, count + 1);
    } else {
      overflow.push(r);
    }
  }
  return [...head, ...overflow];
}

function gtinOf(r: RankedProduct): string | null {
  const a = r.product.attributes ?? {};
  return normalizeGtin(String(a.gtin ?? a.ean ?? a.upc ?? "") || null);
}

/**
 * Mesmo produto/variante por GTIN (Qualidade de Busca 02/12/2026). Medido na
 * produção: "fone bluetooth" tinha 17 anúncios repetindo o MESMO GTIN, "notebook
 * gamer" 19. Regras:
 *  - mesmo GTIN + mesma loja → anúncio repetido: fica só o 1º (melhor ranqueado);
 *  - mesmo GTIN em lojas diferentes → UM produto com várias ofertas (vira
 *    comparação de preço, não posições repetidas);
 *  - sem GTIN, nada é agrupado entre lojas (título parecido não prova que é o
 *    mesmo produto — "128GB" × "256GB" quase sempre só difere num número).
 * GTIN diferente nunca é agrupado: cada cor/capacidade/voltagem tem o seu.
 */
export function mergeByGtin(results: RankedProduct[]): RankedProduct[] {
  const byGtin = new Map<string, RankedProduct>();
  const out: RankedProduct[] = [];
  for (const r of results) {
    const g = gtinOf(r);
    if (!g) { out.push(r); continue; }
    const first = byGtin.get(g);
    if (!first) {
      const copy = { ...r, product: { ...r.product, offers: [...r.product.offers] } };
      byGtin.set(g, copy);
      out.push(copy);
      continue;
    }
    const stores = new Set(first.product.offers.map((o) => deaccentLower(o.store)));
    for (const o of r.product.offers) {
      if (stores.has(deaccentLower(o.store))) continue; // repetido da mesma loja
      first.product.offers.push(o);
      stores.add(deaccentLower(o.store));
    }
  }
  return out;
}

/**
 * Diversidade por faixa de relevância: o excedente de um merchant vai pro fim
 * da PRÓPRIA faixa, nunca para trás de produtos errados/menos relevantes.
 */
function diversifyWithinBands(results: RankedProduct[]): RankedProduct[] {
  if (!results.some((r) => r.relevance)) return diversifyByMerchant(results);
  const out: RankedProduct[] = [];
  let i = 0;
  while (i < results.length) {
    const band = results[i].relevance?.band ?? -1;
    let j = i;
    while (j < results.length && (results[j].relevance?.band ?? -1) === band) j++;
    out.push(...diversifyByMerchant(results.slice(i, j)));
    i = j;
  }
  return out;
}

export function dedupeAndDiversify(results: RankedProduct[]): RankedProduct[] {
  return diversifyWithinBands(mergeByGtin(dedupeByStoreTitlePrice(results)));
}
