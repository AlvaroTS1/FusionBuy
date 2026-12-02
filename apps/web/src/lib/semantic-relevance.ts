/**
 * Semantic Relevance (composição, Sprint FSKE) — mesmo padrão já usado pelo
 * peso comercial (`applyCommercialPreference`): roda DEPOIS do Ranking
 * Engine, nunca dentro dele.
 *
 * Por que ordenar pelo SCORE (não só separar "nunca compete" do resto):
 * a base de conhecimento de categoria (categories.json) nunca vai cobrir
 * 100% do vocabulário de todo catálogo (evidência real: feed da Nike tem
 * "Meião", "Sacola", centenas de substantivos que não são nem tênis nem
 * claramente "roupa" registrada) — manter uma lista negativa crescente pra
 * cada palavra que NÃO é o produto principal não escala (exatamente o
 * problema que o FSKE existe pra resolver). Ordenar por score aproveita que
 * um match POSITIVO de categoria (+30) sempre supera um item não
 * reconhecido (neutro, ~50-65) que por sua vez sempre supera um "nunca
 * compete" confirmado (~10-25) — três camadas emergem do score sem precisar
 * enumerar exceção nenhuma. Ordenação ESTÁVEL: em empate de score, mantém a
 * ordem que o Ranking Engine já decidiu (preço/avaliação/popularidade).
 */
import type { RankedProduct } from "@/engines/ranking/ranking-engine";
import { scoreProduct, type FskeResult } from "@/engines/fske";

export function applySemanticRelevance(fske: FskeResult, ranked: RankedProduct[]): RankedProduct[] {
  if (!fske.category) return ranked; // nada resolvido — não há base pra nudge nenhum

  return ranked
    .map((r, index) => ({
      r,
      index, // desempate estável — Array.sort não garante estabilidade em todo runtime
      semantic: scoreProduct(fske, {
        title: r.product.title,
        brandName: r.product.brand.name,
        categoryName: r.product.category.name,
      }),
    }))
    // Faixa de relevância (relevance-ranking.ts) é soberana: o score semântico só
    // reordena DENTRO da faixa. Sem isso, "Apple iPhone 15 Pro" (faixa 3) passava
    // o "iPhone 15" exato (faixa 4) — etapa 3, 02/12/2026.
    .sort((a, b) => (b.r.relevance?.band ?? -1) - (a.r.relevance?.band ?? -1) || b.semantic.score - a.semantic.score || a.index - b.index)
    .map((w) => w.r);
}
