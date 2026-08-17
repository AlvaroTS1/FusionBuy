/**
 * Shopping Intelligence Engine™ · Selos de confiança (Objetivo 5)
 * Cada selo só aparece com um critério objetivo e verificável — nunca
 * inventado. Por isso, dos 7 selos pedidos na Sprint, 2 NÃO são implementados
 * aqui de propósito (ver nota abaixo): não existe nenhum campo real de prazo
 * de entrega nem de sustentabilidade no Product Index hoje. Inventar esses
 * dois selos violaria o próprio princípio desta Sprint ("jamais inventados").
 * Documentado no relatório final da Sprint, não escondido.
 */
import { bestPrice, type Product } from "@/engines/product-index/types";
import type { TrustBadge } from "./types";

// Mesmo limiar já usado em decision-engine.ts (facts(): popularity >= 80 -> "muito procurado")
// e em ranking-engine.ts (sPop >= 0.75 -> "muito procurado"). Reaproveitado por consistência,
// não um número novo inventado para esta Sprint.
const TRENDING_POPULARITY_THRESHOLD = 80;
const HIGH_RATING_THRESHOLD = 4.5;

export function computeTrustBadges(product: Product, candidates: Product[], mainPickId: string | null): TrustBadge[] {
  const badges: TrustBadge[] = [];

  if (mainPickId && product.id === mainPickId) {
    badges.push({ id: "best_pick", emoji: "🏆", label: "Melhor escolha", criterion: "Recomendação principal do Decision Engine" });
  }

  const price = bestPrice(product);
  const pricedCandidates = candidates.filter((p) => Number.isFinite(bestPrice(p)));
  if (Number.isFinite(price) && pricedCandidates.length > 0) {
    const minPrice = Math.min(...pricedCandidates.map(bestPrice));
    if (price === minPrice) {
      badges.push({ id: "best_price", emoji: "💰", label: "Melhor preço", criterion: `Menor preço entre os ${pricedCandidates.length} produtos analisados` });
    }
  }

  if (product.rating >= HIGH_RATING_THRESHOLD && product.ratingCount > 0) {
    badges.push({
      id: "best_rating",
      emoji: "⭐",
      label: "Melhor avaliação",
      criterion: `Nota ${product.rating.toFixed(1)} com ${product.ratingCount.toLocaleString("pt-BR")} avaliações reais`,
    });
  }

  if (product.popularity >= TRENDING_POPULARITY_THRESHOLD) {
    badges.push({ id: "trending", emoji: "🔥", label: "Tendência", criterion: `Popularidade ${product.popularity}/100 (dado real do catálogo/conector)` });
  }

  const hasValidOffer = product.offers.some((o) => o.inStock && o.priceBRL > 0 && Boolean(o.url));
  if (hasValidOffer) {
    badges.push({ id: "safe_purchase", emoji: "🛡", label: "Compra segura", criterion: "Estoque confirmado e oferta com link e preço válidos" });
  }

  return badges;
}
