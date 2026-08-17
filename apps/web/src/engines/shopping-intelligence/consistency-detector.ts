/**
 * Shopping Intelligence Engine™ · Detector de inconsistências (Objetivo 6)
 * Critérios 100% objetivos e determinísticos — nunca um "score de confiança"
 * misterioso. Produtos com sinalização EXCLUSION-WORTHY nunca entram em
 * destaque nem no grid (Objetivo 10 usa isso no gate de qualidade).
 *
 * "missing_image" é reportado mas NUNCA exclui um produto: o catálogo seed/
 * demo (e vários fallbacks reais de conector) usam imagem-placeholder de
 * propósito quando não há foto real — excluir por isso apagaria o catálogo
 * inteiro (bug real encontrado em teste ao vivo desta Sprint, corrigido
 * antes do deploy). Um produto sem foto real não é um produto INCONSISTENTE
 * — é só uma foto ruim; a exclusão é reservada para sinais de que a OFERTA
 * em si pode ser falsa/quebrada.
 */
import { bestPrice, type Product } from "@/engines/product-index/types";
import type { InconsistencyFlag, InconsistencyReason } from "./types";

const PLACEHOLDER_IMAGE_PATTERNS = [/picsum\.photos/i, /placeholder/i, /^$/];
// Abaixo de 15% da mediana da MESMA categoria é estatisticamente um outlier
// de preço — comparado só dentro da categoria pra não confundir domínios
// completamente diferentes (ex.: uma música de R$1,90 vs. um tênis de R$300).
const LOW_PRICE_OUTLIER_RATIO = 0.15;
const MIN_SAME_CATEGORY_SAMPLE = 4;

// Só estes motivos tiram um produto do grid/decisão. "missing_image" fica de
// fora de propósito (ver comentário acima) — continua reportado, só não exclui.
const EXCLUSION_WORTHY: ReadonlySet<InconsistencyReason> = new Set(["no_valid_offer", "broken_offer", "price_outlier_low", "duplicate_listing"]);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function normalizedKey(p: Product): string {
  return `${p.title.trim().toLowerCase()}|${bestPrice(p)}`;
}

/**
 * Avalia UM produto dentro do conjunto de candidatos (precisa do conjunto
 * inteiro para calcular a mediana de preço por categoria e detectar duplicatas).
 */
export function detectInconsistencies(product: Product, candidates: Product[]): InconsistencyFlag[] {
  const flags: InconsistencyFlag[] = [];

  const validOffers = product.offers.filter((o) => o.priceBRL > 0 && Boolean(o.url));
  if (validOffers.length === 0) {
    flags.push({ reason: "no_valid_offer", detail: "Nenhuma oferta com preço e link válidos" });
  }

  if (PLACEHOLDER_IMAGE_PATTERNS.some((re) => re.test(product.imageUrl))) {
    flags.push({ reason: "missing_image", detail: "Imagem é um placeholder genérico, não uma foto real do produto (informativo — não exclui)" });
  }

  const brokenOffer = product.offers.some((o) => !o.url || !/^https?:\/\//i.test(o.url));
  if (brokenOffer) {
    flags.push({ reason: "broken_offer", detail: "Ao menos uma oferta não tem link de compra válido" });
  }

  const price = bestPrice(product);
  const sameCategoryPool = candidates.filter((p) => p.category.name === product.category.name && Number.isFinite(bestPrice(p)));
  if (Number.isFinite(price) && sameCategoryPool.length >= MIN_SAME_CATEGORY_SAMPLE) {
    const med = median(sameCategoryPool.map(bestPrice));
    if (med > 0 && price < med * LOW_PRICE_OUTLIER_RATIO) {
      flags.push({ reason: "price_outlier_low", detail: `Preço (R$ ${price.toFixed(2)}) muito abaixo da mediana da categoria (R$ ${med.toFixed(2)})` });
    }
  }

  const key = normalizedKey(product);
  const duplicateCount = candidates.filter((p) => p.id !== product.id && normalizedKey(p) === key).length;
  if (duplicateCount > 0) {
    flags.push({ reason: "duplicate_listing", detail: `Mesmo título e preço aparecem em outro(s) ${duplicateCount} anúncio(s)` });
  }

  return flags;
}

/**
 * Só os motivos que realmente tiram um produto do grid/decisão (não conta
 * "missing_image", informativo).
 *
 * "duplicate_listing" é tratado à parte: exclui só as CÓPIAS EXTRAS de um
 * grupo (mantém a primeira ocorrência, na ordem já ranqueada de `candidates`)
 * — nunca o grupo inteiro. Bug real encontrado em produção: o feed oficial
 * da Awin repete título+preço entre variantes de tamanho/cor do mesmo
 * produto (SKUs diferentes, mesma ficha comercial); isso não é uma oferta
 * falsa duplicada, é o catálogo real do lojista. Excluir o grupo inteiro
 * apagava ~91% dos candidatos Adidas de toda busca.
 */
export function hasExclusionWorthyFlag(product: Product, candidates: Product[]): boolean {
  for (const f of detectInconsistencies(product, candidates)) {
    if (f.reason === "duplicate_listing") {
      const key = normalizedKey(product);
      const firstIndex = candidates.findIndex((p) => normalizedKey(p) === key);
      if (candidates.indexOf(product) !== firstIndex) return true;
      continue;
    }
    if (EXCLUSION_WORTHY.has(f.reason)) return true;
  }
  return false;
}

/** Filtra a lista de candidatos, removendo só os com sinalização exclusion-worthy (Objetivo 6/10). */
export function excludeInconsistent(candidates: Product[]): Product[] {
  return candidates.filter((p) => !hasExclusionWorthyFlag(p, candidates));
}
