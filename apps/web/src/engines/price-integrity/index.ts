/**
 * Price Integrity — frescor do preço, avisos ao cliente e trava contra
 * comparação falsa. Puro (sem rede, sem banco): pode ser usado por qualquer
 * conector sem mexer na arquitetura existente.
 */
import type { Offer, Product } from "@/engines/product-index/types";
import { bestOffer } from "@/engines/product-index/types";
import { compareProducts, type IdentityComparison, type IdentityConflict } from "./identity";
import type { Freshness, PriceCondition, PriceQuote } from "./types";

export * from "./types";
export * from "./identity";

/**
 * Idade máxima de um preço antes de ser tratado como desatualizado.
 * O ML não publica um TTL: recomenda assinar o tópico items_prices e
 * reconsultar /prices ao ser notificado, respeitando o rate limit por app
 * (429 → backoff com jitter). Sem notificações, 1 h é o teto conservador.
 */
export const PRICE_MAX_AGE_MS: Record<string, number> = {
  mercadolivre: 60 * 60 * 1000,
  default: 24 * 60 * 60 * 1000,
};

export function maxAgeFor(source: string): number {
  return source.startsWith("mercadolivre") ? PRICE_MAX_AGE_MS.mercadolivre : PRICE_MAX_AGE_MS.default;
}

export function assessFreshness(q: Pick<PriceQuote, "observedAt" | "promotion" | "source">, now: Date): Freshness {
  const t = now.getTime();
  if (q.promotion?.endsAt && Date.parse(q.promotion.endsAt) < t) return "promotion_expired";
  if (q.promotion?.startsAt && Date.parse(q.promotion.startsAt) > t) return "promotion_not_started";
  if (!q.observedAt) return "unknown";
  const age = t - Date.parse(q.observedAt);
  if (Number.isNaN(age)) return "unknown";
  return age > maxAgeFor(q.source) ? "stale" : "fresh";
}

const MELI_STORE = /mercado\s*livre|mercadolivre|mercadolibre/i;

export function isMercadoLivreOffer(o: Pick<Offer, "store" | "connector" | "url"> | undefined): boolean {
  if (!o) return false;
  return MELI_STORE.test(o.store) || o.connector.startsWith("mercadolivre") || /mercadoli(vre|bre)\./i.test(o.url);
}

/** Todas as condições (comprovadas + possíveis) que afetam o preço desta oferta. */
export function priceConditionsOf(o: Offer | undefined): PriceCondition[] {
  if (!o) return [];
  const q = o.priceQuote;
  if (q) return [...new Set([...q.knownConditions, ...q.possibleVariations])];
  // Sem cotação detalhada: no ML, as variações são documentadas pela própria loja.
  return isMercadoLivreOffer(o) ? ["login", "loyalty_level", "coupon", "payment_method", "region"] : [];
}

const LABELS: Record<PriceCondition, string> = {
  loyalty_level: "nível de comprador/Meli+",
  login: "conta logada",
  coupon: "cupom",
  payment_method: "forma de pagamento",
  region: "região/CEP",
  channel: "canal de venda",
  quantity: "quantidade",
  time_window: "promoção por tempo limitado",
};

export function conditionLabels(cs: PriceCondition[]): string[] {
  return cs.map((c) => LABELS[c]);
}

export interface PriceNotice {
  /** true quando o preço exibido pode não ser o que o cliente pagará. */
  conditional: boolean;
  conditions: PriceCondition[];
  freshness: Freshness;
  /** Texto curto em pt-BR para a interface. */
  text: string | null;
}

export function priceNoticeFor(o: Offer | undefined, now = new Date()): PriceNotice {
  const conditions = priceConditionsOf(o);
  const freshness = o?.priceQuote ? assessFreshness(o.priceQuote, now) : "unknown";
  const conditional = conditions.length > 0 || freshness === "stale" || freshness === "promotion_expired";
  let text: string | null = null;
  if (freshness === "promotion_expired") text = "A promoção deste preço já terminou; confira o valor atual na loja.";
  else if (freshness === "stale") text = "Preço consultado há mais de " + Math.round(maxAgeFor(o!.priceQuote!.source) / 3_600_000) + " h; pode ter mudado.";
  else if (conditions.length) text = `Preço pode mudar na loja (${conditionLabels(conditions).join(", ")}). Preço final e frete confirmados no site.`;
  return { conditional, conditions, freshness, text };
}

// ---------------------------------------------------------------- comparação

export type PriceClaim = "allowed" | "not_same_product" | "unconfirmed_identity" | "conditional_price" | "stale_price";

export interface ComparisonAssessment {
  verdict: IdentityComparison["verdict"];
  basis: IdentityComparison["basis"];
  conflicts: Array<IdentityConflict & { pair: [string, string] }>;
  /** Podemos afirmar "mais barato pelo mesmo produto"? */
  priceClaim: PriceClaim;
}

/**
 * Avalia um grupo de produtos. Só permite afirmar economia/"mais barato pelo
 * mesmo produto" quando: identidade comprovada (GTIN/catálogo), sem conflito,
 * e nenhum preço condicional ou desatualizado. Comparar produtos diferentes
 * continua permitido — só não chamamos de "o mesmo produto mais barato".
 */
export function assessComparison(products: Product[], now = new Date()): ComparisonAssessment {
  const conflicts: ComparisonAssessment["conflicts"] = [];
  let verdict: IdentityComparison["verdict"] = "same";
  let basis: IdentityComparison["basis"] = null;
  for (let i = 0; i < products.length; i++) {
    for (let j = i + 1; j < products.length; j++) {
      const c = compareProducts(products[i], products[j]);
      for (const x of c.conflicts) conflicts.push({ ...x, pair: [products[i].id, products[j].id] });
      if (c.verdict === "different") verdict = "different";
      else if (c.verdict === "unconfirmed" && verdict === "same") verdict = "unconfirmed";
      if (c.verdict === "same") basis ??= c.basis;
    }
  }
  if (products.length < 2) verdict = "unconfirmed";
  if (verdict !== "same") basis = null;

  let priceClaim: PriceClaim = "allowed";
  if (verdict === "different") priceClaim = "not_same_product";
  else if (verdict === "unconfirmed") priceClaim = "unconfirmed_identity";
  else {
    const notices = products.map((p) => priceNoticeFor(bestOffer(p), now));
    if (notices.some((n) => n.freshness === "stale" || n.freshness === "promotion_expired")) priceClaim = "stale_price";
    else if (notices.some((n) => n.conditions.length > 0)) priceClaim = "conditional_price";
  }
  return { verdict, basis, conflicts, priceClaim };
}
