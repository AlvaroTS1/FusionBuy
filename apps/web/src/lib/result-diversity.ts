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

export function dedupeAndDiversify(results: RankedProduct[]): RankedProduct[] {
  return diversifyByMerchant(dedupeByStoreTitlePrice(results));
}
