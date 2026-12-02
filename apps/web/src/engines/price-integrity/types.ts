/**
 * Price Integrity — tipos (02/12/2026).
 *
 * Um preço no Fusion Buy é sempre uma OBSERVAÇÃO: de qual fonte veio, quando
 * foi consultado e sob quais condições vale. Nunca um "preço universal".
 * Ver docs/AUDITORIA_DIVERGENCIA_PRECOS_MERCADO_LIVRE.md.
 */

/**
 * Condições que podem mudar o preço que um comprador paga.
 *  - loyalty_level: nível do comprador (ML: buyer_loyalty_3..6 / top_deal_price).
 *  - login: preço só aparece com conta logada (ex.: oferta exclusiva).
 *  - coupon: cupom (ML: cupom do vendedor, aplicado sobre o total no checkout).
 *  - payment_method: Pix, cartão, parcelamento (ML: campanha BANK/PIX co-financiada).
 *  - region: CEP/geolocalização (frete, vendedor destacado, disponibilidade).
 *  - channel: canal de venda (ML: channel_marketplace × channel_mshops etc.).
 *  - quantity: preço por quantidade (atacado/B2B).
 *  - time_window: promoção com início/fim.
 */
export type PriceCondition =
  | "loyalty_level"
  | "login"
  | "coupon"
  | "payment_method"
  | "region"
  | "channel"
  | "quantity"
  | "time_window";

export interface PromotionInfo {
  id?: string | null;
  type?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}

/** Preço observado numa fonte, com procedência. */
export interface PriceQuote {
  /** Fonte/endpoint (ex.: "mercadolivre:/items/{id}/sale_price", "awin-feed"). */
  source: string;
  /** ISO 8601 do momento da consulta; null = desconhecido (nunca inventado). */
  observedAt: string | null;
  /** Preço ANUNCIADO pela fonte para o contexto consultado. */
  amountBRL: number;
  /** Preço "de" (riscado) informado pela própria fonte, se houver. */
  regularAmountBRL?: number | null;
  promotion?: PromotionInfo | null;
  /** Condições COMPROVADAS nos dados da fonte para este preço. */
  knownConditions: PriceCondition[];
  /** Condições DOCUMENTADAS pela loja que podem alterar o preço final, mas que a fonte não informa para este comprador. */
  possibleVariations: PriceCondition[];
  /** O preço final só é confirmado na loja (sempre true: não consultamos checkout). */
  finalPriceConfirmedAtStore: true;
  /** Frete incluso no amount? Nunca, salvo prova em contrário. */
  shippingIncluded: false;
}

export type Freshness = "fresh" | "stale" | "promotion_expired" | "promotion_not_started" | "unknown";
