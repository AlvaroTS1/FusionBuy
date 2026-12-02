/**
 * Textos localizados para os avisos de preço (engines/price-integrity).
 * A lógica (condições, frescor, identidade) fica no motor; aqui só o texto.
 */
import type { Offer, Product } from "@/engines/product-index/types";
import { assessComparison, priceNoticeFor, type ComparisonAssessment } from "@/engines/price-integrity";
import type { Dictionary } from "@/i18n/dictionary-type";
import { isConvertedPrice } from "@/lib/relevance-ranking";

/** Aviso curto sob o preço de uma oferta; null quando não há o que avisar. */
export function offerPriceNotice(dict: Dictionary, offer: Offer | undefined, now = new Date()): string | null {
  // Preço estrangeiro convertido nunca é apresentado como preço final brasileiro.
  if (isConvertedPrice(offer)) return dict.price.convertedForeign;
  const n = priceNoticeFor(offer, now);
  if (n.freshness === "promotion_expired") return dict.price.promoEnded;
  if (n.freshness === "stale") return dict.price.stale;
  if (n.conditions.length === 0) return null;
  const labels = n.conditions.map((c) => dict.price.conditions[c]).join(", ");
  return `${dict.price.mayChange(labels)} ${dict.price.finalAtStore}`;
}

export interface ComparisonNotice {
  tone: "ok" | "warn";
  text: string;
  assessment: ComparisonAssessment;
}

/** Faixa da comparação: diz se os itens são (comprovadamente) o mesmo produto. */
export function comparisonNotice(dict: Dictionary, products: Product[], now = new Date()): ComparisonNotice | null {
  if (products.length < 2) return null;
  const a = assessComparison(products, now);
  const field = (f: string) => dict.price.fields[f] ?? f;
  switch (a.priceClaim) {
    case "allowed":
      return { tone: "ok", text: dict.price.sameProduct(field(a.basis ?? "gtin")), assessment: a };
    case "not_same_product": {
      const diffs = [...new Map(a.conflicts.map((c) => [c.field, `${field(c.field)}: ${c.a} × ${c.b}`])).values()].slice(0, 3).join("; ");
      return { tone: "warn", text: dict.price.differentProduct(diffs), assessment: a };
    }
    case "unconfirmed_identity":
      return { tone: "warn", text: dict.price.unconfirmedProduct, assessment: a };
    case "conditional_price":
      return { tone: "warn", text: `${dict.price.sameProduct(field(a.basis ?? "gtin"))} ${dict.price.conditionalPrice}`, assessment: a };
    case "stale_price":
      return { tone: "warn", text: `${dict.price.sameProduct(field(a.basis ?? "gtin"))} ${dict.price.stalePrice}`, assessment: a };
  }
}
