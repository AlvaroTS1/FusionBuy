/**
 * Presentation-only: deriva "destaques" visuais a partir dos resultados que o
 * sistema JA retornou. Nao altera ranking, nem motores, nem contratos — apenas
 * decide qual selo mostrar em cada card para orientar o olhar do usuario.
 */
import { bestOffer, bestPrice, type Product } from "@/engines/product-index/types";
import type { ResultProduct } from "@/lib/types";

export type BadgeTone = "recommended" | "price" | "rating" | "value" | "savings";

export interface Badge {
  label: string;
  icon: string;
  tone: BadgeTone;
}

const CLASSES: Record<BadgeTone, string> = {
  recommended: "bg-accent text-white",
  price: "bg-emerald-500 text-white",
  rating: "bg-amber-500 text-white",
  value: "bg-sky-500 text-white",
  savings: "bg-rose-500 text-white",
};

export function badgeClass(tone: BadgeTone): string {
  return CLASSES[tone];
}

/** Economia de um produto = maior preco entre lojas − melhor preco. */
function savingsOf(p: Product): number {
  if (p.offers.length < 2) return 0;
  const prices = p.offers.map((o) => o.priceBRL);
  return Math.max(...prices) - Math.min(...prices);
}

/** Valor (custo-benefício) = avaliacao por real, normalizado o suficiente para ordenar. */
function valueOf(p: Product): number {
  const price = bestPrice(p);
  if (!Number.isFinite(price) || price <= 0) return 0;
  return (p.rating * Math.log10(p.ratingCount + 10)) / price;
}

/**
 * Atribui no maximo UM selo por produto, e cada tipo de selo a apenas UM produto
 * (o melhor candidato). Assim os destaques se espalham e cada um tem identidade.
 * Prioridade: Melhor escolha > Menor preço > Melhor avaliação > Custo-benefício > Maior economia.
 */
export function computeBadges(results: ResultProduct[]): Map<string, Badge> {
  const out = new Map<string, Badge>();
  if (results.length === 0) return out;

  const claim = (id: string | undefined, badge: Badge) => {
    if (!id) return;
    if (out.has(id)) return; // ja tem um selo mais prioritario
    out.set(id, badge);
  };

  // Melhor escolha = maior score do proprio ranking do sistema.
  const byScore = [...results].sort((a, b) => (b._score ?? 0) - (a._score ?? 0));
  claim(byScore[0]?.id, { label: "Melhor escolha", icon: "🏆", tone: "recommended" });

  // Menor preço.
  const byPrice = [...results].sort((a, b) => bestPrice(a) - bestPrice(b));
  claim(byPrice[0]?.id, { label: "Menor preço", icon: "💰", tone: "price" });

  // Melhor avaliação (desempate por volume de avaliacoes).
  const byRating = [...results].sort(
    (a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount,
  );
  claim(byRating[0]?.id, { label: "Melhor avaliação", icon: "⭐", tone: "rating" });

  // Melhor custo-benefício.
  const byValue = [...results].sort((a, b) => valueOf(b) - valueOf(a));
  claim(byValue[0]?.id, { label: "Custo-benefício", icon: "⚡", tone: "value" });

  // Maior economia (entre lojas do mesmo produto).
  const bySavings = [...results].sort((a, b) => savingsOf(b) - savingsOf(a));
  const topSavings = bySavings[0];
  if (topSavings && savingsOf(topSavings) > 0) {
    claim(topSavings.id, { label: "Maior economia", icon: "📉", tone: "savings" });
  }

  return out;
}

/** Rótulo curto da melhor loja/oferta, para o card. */
export function offerLine(p: Product): string {
  const o = bestOffer(p);
  if (!o) return "sem oferta disponível";
  const parts = [o.store];
  if (o.freeShipping) parts.push("frete grátis");
  if (p.offers.length > 1) parts.push(`${p.offers.length} lojas`);
  return parts.join(" · ");
}
