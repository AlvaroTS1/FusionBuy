/**
 * Ordenação final da busca (Qualidade de Busca — 02/12/2026).
 *
 * Extraída do discovery-service para que o serviço e o avaliador de qualidade
 * (scripts/search-quality) usem EXATAMENTE a mesma cadeia:
 *
 *   rank() → nível semântico → FAIXA DE RELEVÂNCIA → peso comercial (dentro
 *   da faixa) → FSKE "nunca compete" → dedup/GTIN/diversidade → importados.
 *
 * Relevância vem antes de comissão: o peso comercial nunca troca produtos de
 * faixas diferentes (commercial-preference.ts).
 */
import { rank, type RankedProduct, type SortStrategy } from "@/engines/ranking/ranking-engine";
import type { Product } from "@/engines/product-index/types";
import { applySemanticTier } from "@/lib/semantic-tier";
import { applyRelevanceRanking, buildQueryProfile } from "@/lib/relevance-ranking";
import { applyCommercialPreference } from "@/lib/commercial-preference";
import { applySemanticRelevance } from "@/lib/semantic-relevance";
import { dedupeAndDiversify } from "@/lib/result-diversity";
import { demoteImports } from "@/lib/import-demotion";
import { resolveShoppingKnowledge } from "@/engines/fske";

export interface OrderingInput {
  text: string;
  brand?: string | null;
  sort?: SortStrategy;
  requiredTerms: readonly string[];
  fske?: ReturnType<typeof resolveShoppingKnowledge>;
}

/**
 * Produto ERRADO (faixa 0: modelo/geração, público, marca, GTIN diferentes, ou
 * acessório quando se pediu o produto) não é resultado: sai da lista em vez de
 * "preencher" a busca. Quando nada sobra, a interface leva aos atalhos
 * oficiais (Mercado Livre, Amazon, AliExpress) — nunca inventa produto.
 */
export function orderAndFilterSearchResults(products: Product[], input: OrderingInput): { results: RankedProduct[]; wrong: RankedProduct[] } {
  const ordered = orderSearchResults(products, input);
  const results: RankedProduct[] = [];
  const wrong: RankedProduct[] = [];
  for (const r of ordered) (r.relevance && r.relevance.band === 0 ? wrong : results).push(r);
  return { results, wrong };
}

/** A melhor oferta mostrada não é o produto pedido com segurança (faixa < 3) → atalhos primeiro. */
export function shouldShowShortcutsFirst(results: RankedProduct[]): boolean {
  const top = results[0];
  return !top || (top.relevance != null && top.relevance.band < 3);
}

export function orderSearchResults(products: Product[], input: OrderingInput): RankedProduct[] {
  const sort = input.sort ?? "relevance";
  const fske = input.fske ?? resolveShoppingKnowledge(input.text);
  const profile = buildQueryProfile(input.text, input.brand ?? null);
  const relevant = applyRelevanceRanking(
    applySemanticTier(rank(products, sort), input.requiredTerms),
    profile,
    sort === "relevance" ? "full" : "demoteWrongOnly",
  );
  return demoteImports(dedupeAndDiversify(applySemanticRelevance(fske, applyCommercialPreference(relevant))));
}
