/**
 * Semantic Tier (Fase 17 — Reconstrução da Intenção de Busca)
 * Motor de INTENÇÃO, não de boost: separa candidatos em NÍVEIS por quantos
 * termos da consulta (produto + qualificadores) aparecem de fato no TÍTULO
 * do produto — a identidade real, não brand/category (rótulo de
 * departamento, já provou vazar "gamer"/"mecânico" por conta própria).
 *
 * Bug de classe real de produção: "mouse gamer" trazia um mouse comum no
 * topo porque o Ranking Engine (preço/rating/popularidade) decidia a ordem
 * final sem saber que aquele produto não tinha "gamer" em lugar nenhum —
 * um produto ERRADO mais barato vencia um produto CERTO mais caro. A regra
 * geral: preço/rating/popularidade só desempatam DENTRO do mesmo nível de
 * intenção; nunca atravessam um nível melhor. Isso não usa taxonomia de
 * palavras — os próprios tokens da consulta SÃO os qualificadores, então
 * qualquer combinação futura ("teclado ergonômico", "fone bluetooth")
 * already funciona sem precisar cadastrar a palavra em lugar nenhum.
 */
import type { RankedProduct } from "@/engines/ranking/ranking-engine";
import type { Product } from "@/engines/product-index/types";
import { canonicalTokens } from "@/engines/query/tokenizer";

/**
 * Conta quantos `requiredTerms` (cada um pode ser multi-palavra) têm TODOS
 * os seus tokens canônicos presentes no título do produto — mesma
 * disciplina de fronteira de palavra usada em todo o resto do motor
 * (canonicalTokens já normaliza acento/plural/singular dos dois lados).
 */
function titleTier(product: Product, requiredTerms: readonly string[]): number {
  const titleTokens = new Set(canonicalTokens(product.title));
  let tier = 0;
  for (const term of requiredTerms) {
    const termTokens = canonicalTokens(term);
    if (termTokens.length > 0 && termTokens.every((t) => titleTokens.has(t))) tier++;
  }
  return tier;
}

/**
 * Reordena de forma ESTÁVEL: agrupa por `titleTier` (desc), preservando a
 * ordem comercial (rank()) já calculada DENTRO de cada nível. Nunca remove
 * nenhum produto — só corrige a ORDEM, exatamente como dedupeAndDiversify e
 * applyCommercialPreference já fazem (composição, sem duplicar lógica de
 * busca/filtro).
 */
export function applySemanticTier(ranked: RankedProduct[], requiredTerms: readonly string[]): RankedProduct[] {
  if (requiredTerms.length === 0 || ranked.length === 0) return ranked;
  return ranked
    .map((r, index) => ({ r, index, tier: titleTier(r.product, requiredTerms) }))
    .sort((a, b) => (b.tier - a.tier) || (a.index - b.index))
    .map((x) => x.r);
}

/** Exposto para observabilidade (traceSearch). */
export function computeTitleTier(product: Product, requiredTerms: readonly string[]): number {
  return titleTier(product, requiredTerms);
}
