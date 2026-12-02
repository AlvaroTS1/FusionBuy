/**
 * Preferência comercial (Missão Omega — AWIN Oficial V1)
 * Camada de COMPOSIÇÃO sobre a saída do Ranking Engine — nenhuma linha do
 * ranking-engine.ts é tocada. Regra elegante e auditável, com DOIS critérios
 * concretos (não só um score abstrato):
 *
 *   1) PREÇO: a loja oficial só passa à frente de um vizinho de marketplace
 *      se o preço dela não for mais que 15% maior (ou for igual/mais barata).
 *      "Se o marketplace tiver MUITO mais barato, ele continua podendo
 *      vencer" — o Fusion Engine continua soberano sobre preço.
 *   2) RANKING: além disso, o score do Ranking Engine precisa estar a até
 *      10% do vizinho — evita promover um produto que o próprio Ranking já
 *      considera nitidamente pior por outros motivos (nota, popularidade).
 *
 * Produto claramente pior (mais caro OU score muito distante) NUNCA sobe —
 * o peso comercial desempata entre equivalentes, nunca inventa ranking.
 * Quando uma promoção acontece, o motivo é anexado ao `reason` já exibido ao
 * usuário (mesmo campo que o Ranking Engine já preenche) — nenhuma API nova.
 *
 * Estável e determinístico: uma única varredura de promoção limitada;
 * a ordem relativa entre produtos da mesma origem nunca muda.
 */
import type { RankedProduct } from "@/engines/ranking/ranking-engine";
import { bestPrice, type Product } from "@/engines/product-index/types";

/**
 * Conectores cuja origem é a PRÓPRIA loja do merchant (nunca marketplace).
 * "awin" é o AwinConnector antigo (Publisher API — nunca retorna produto,
 * seu endpoint de feed está errado e não foi corrigido, ver Feed Engine);
 * "awin-feed" é o Feed Engine novo (banco local sincronizado via
 * productdata.awin.com) — esse é quem realmente traz produtos oficiais hoje.
 */
export const OFFICIAL_STORE_CONNECTORS = new Set(["awin", "awin-feed"]);

const SCORE_TOLERANCE = 0.9; // oficial precisa ter >= 90% do score do vizinho
const PRICE_TOLERANCE = 1.15; // oficial pode ser até 15% mais caro que o vizinho

export function isOfficialStore(product: Product): boolean {
  return product.offers.some((o) => OFFICIAL_STORE_CONNECTORS.has(o.connector));
}

/** true quando a troca é justificada: preço equivalente (ou melhor) E score próximo. */
function officialBeatsNeighbor(official: RankedProduct, neighbor: RankedProduct): boolean {
  // Comissão nunca atravessa relevância (Qualidade de Busca 02/12/2026).
  if (official.relevance && neighbor.relevance && official.relevance.band !== neighbor.relevance.band) return false;
  const officialPrice = bestPrice(official.product);
  const neighborPrice = bestPrice(neighbor.product);
  const priceOk = !Number.isFinite(officialPrice) ? false : officialPrice <= neighborPrice * PRICE_TOLERANCE;
  const scoreOk = official.score >= neighbor.score * SCORE_TOLERANCE;
  return priceOk && scoreOk;
}

export function applyCommercialPreference(ranked: RankedProduct[]): RankedProduct[] {
  if (ranked.length < 2) return ranked;
  const out = [...ranked];
  // Varredura única: oficial sobe uma posição por vez enquanto o vizinho de
  // cima for marketplace com preço/score equivalentes. (Insertion-sort
  // limitado = estável.)
  for (let i = 1; i < out.length; i++) {
    if (!isOfficialStore(out[i].product)) continue;
    let promoted = false;
    let j = i;
    while (j > 0 && !isOfficialStore(out[j - 1].product) && officialBeatsNeighbor(out[j], out[j - 1])) {
      [out[j - 1], out[j]] = [out[j], out[j - 1]];
      j--;
      promoted = true;
    }
    if (promoted) {
      const store = out[j].product.offers.find((o) => OFFICIAL_STORE_CONNECTORS.has(o.connector))?.store ?? "loja oficial";
      out[j] = { ...out[j], reason: out[j].reason ? `${out[j].reason} · loja oficial (${store})` : `loja oficial (${store})` };
    }
  }
  return out;
}

/** Contagem por origem (Objetivo 8) — auditoria comercial de cada busca. */
export function countBySource(products: Product[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const p of products) {
    const source = p.offers[0]?.connector ?? "desconhecido";
    counts[source] = (counts[source] ?? 0) + 1;
  }
  return counts;
}
