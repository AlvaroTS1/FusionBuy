/**
 * Leitura das respostas DOCUMENTADAS da API de Preços do Mercado Livre
 * (developers.mercadolivre.com.br/pt_br/api-de-precos, atualizada 14/10/2026):
 *
 *  - GET /items/{id}/sale_price?context=channel_marketplace[,buyer_loyalty_N]
 *      → { price_id, amount, regular_amount, currency_id, reference_date,
 *          metadata: { promotion_id, promotion_type } }
 *      "preço de venda vencedor" para o canal e/ou NÍVEL DE COMPRADOR pedidos.
 *  - GET /items/{id}/prices
 *      → { id, prices: [{ id, type: standard|promotion, amount, regular_amount,
 *          currency_id, last_updated, conditions: { context_restrictions[],
 *          start_time, end_time } }] }
 *
 * Só PARSER: nenhuma chamada de rede aqui. A API de desenvolvedor continua
 * fora do comparador até autorização expressa do ML
 * (MELI_API_COMPARATOR_AUTHORIZED — ver mercadolivre-connector.ts).
 *
 * Regras:
 *  1. O preço anunciado vem do sale_price consultado SEM buyer_loyalty
 *     (visitante/comprador comum, canal Mercado Livre).
 *  2. Um sale_price consultado COM buyer_loyalty_N é marcado loyalty_level e
 *     nunca vira preço universal.
 *  3. Em /prices, preços com buyer_loyalty_* são condicionais; preços de
 *     outros canais (channel_mshops, channel_proximity, mp_*) não valem para
 *     o marketplace. Não escolhemos o "vencedor" a partir de /prices — quem
 *     decide é o motor do ML (sale_price).
 *  4. Mesmo o sale_price não inclui cupom, desconto Pix (campanha BANK),
 *     frete por CEP nem recálculos do front — a própria doc (FAQ
 *     "Promoções / Precificação") diz que o front pode divergir da API.
 */
import type { PriceCondition, PriceQuote, PromotionInfo } from "./types";

/** Variações documentadas pelo ML que a API de preços não resolve por comprador. */
export const MELI_POSSIBLE_VARIATIONS: PriceCondition[] = ["coupon", "payment_method", "region", "loyalty_level", "login"];

const LOYALTY = /^buyer_loyalty_\d+$/;
const MARKETPLACE_CHANNEL = "channel_marketplace";

export interface MeliSalePriceResponse {
  price_id?: string;
  amount?: number;
  regular_amount?: number | null;
  currency_id?: string;
  reference_date?: string;
  metadata?: { promotion_id?: string; promotion_type?: string } | null;
}

export interface MeliPriceEntry {
  id?: string;
  type?: string;
  amount?: number;
  regular_amount?: number | null;
  currency_id?: string;
  last_updated?: string;
  conditions?: { context_restrictions?: string[]; start_time?: string | null; end_time?: string | null } | null;
}

/** sale_price → PriceQuote. null se a resposta não for BRL ou não tiver amount. */
export function quoteFromSalePrice(
  itemId: string,
  json: MeliSalePriceResponse,
  context: string[],
  observedAt: string,
): PriceQuote | null {
  if (typeof json?.amount !== "number" || json.amount <= 0) return null;
  if (json.currency_id && json.currency_id !== "BRL") return null;
  const known: PriceCondition[] = [];
  if (context.some((c) => LOYALTY.test(c))) known.push("loyalty_level");
  if (context.some((c) => c !== MARKETPLACE_CHANNEL && !LOYALTY.test(c))) known.push("channel");
  const promotion: PromotionInfo | null = json.metadata?.promotion_id
    ? { id: json.metadata.promotion_id, type: json.metadata.promotion_type ?? null }
    : null;
  if (promotion) known.push("time_window");
  return {
    source: `mercadolivre:/items/${itemId}/sale_price?context=${context.join(",")}`,
    observedAt,
    amountBRL: json.amount,
    regularAmountBRL: typeof json.regular_amount === "number" ? json.regular_amount : null,
    promotion,
    knownConditions: known,
    possibleVariations: MELI_POSSIBLE_VARIATIONS.filter((c) => !known.includes(c)),
    finalPriceConfirmedAtStore: true,
    shippingIncluded: false,
  };
}

export interface MeliPriceListAnalysis {
  /** Preços válidos agora, sem restrição de comprador, no canal Mercado Livre. */
  publicNow: MeliPriceEntry[];
  /** Preços válidos agora restritos a nível de comprador (Meli+/Mercado Pontos). */
  loyaltyRestrictedNow: MeliPriceEntry[];
  /** Promoções agendadas (ainda não começaram). */
  scheduled: MeliPriceEntry[];
  /** Preços de outros canais (não valem para o marketplace). */
  otherChannels: MeliPriceEntry[];
  /** Existe preço diferente conforme o comprador? (comprovado pelos dados) */
  buyerDependent: boolean;
}

/** Classifica /items/{id}/prices no instante `now` — sem eleger vencedor. */
export function analyzePriceList(json: { prices?: MeliPriceEntry[] }, now: Date): MeliPriceListAnalysis {
  const out: MeliPriceListAnalysis = { publicNow: [], loyaltyRestrictedNow: [], scheduled: [], otherChannels: [], buyerDependent: false };
  for (const p of json?.prices ?? []) {
    if (typeof p.amount !== "number") continue;
    const ctx = p.conditions?.context_restrictions ?? [];
    const start = p.conditions?.start_time ? Date.parse(p.conditions.start_time) : null;
    const end = p.conditions?.end_time ? Date.parse(p.conditions.end_time) : null;
    if (end != null && end < now.getTime()) continue; // vencido
    const channels = ctx.filter((c) => c.startsWith("channel_") || c.startsWith("mp_"));
    if (channels.length && !channels.includes(MARKETPLACE_CHANNEL)) { out.otherChannels.push(p); continue; }
    if (start != null && start > now.getTime()) { out.scheduled.push(p); continue; }
    if (ctx.some((c) => LOYALTY.test(c))) out.loyaltyRestrictedNow.push(p);
    else out.publicNow.push(p);
  }
  const publicAmounts = new Set(out.publicNow.map((p) => p.amount));
  out.buyerDependent = out.loyaltyRestrictedNow.some((p) => !publicAmounts.has(p.amount) || out.publicNow.length === 0);
  return out;
}

/**
 * top_deal_price (Central de Promoções): "Preço exclusivo disponível apenas
 * para compradores destaque (níveis 3 a 6 do Mercado Pontos)". Sempre
 * condicional — nunca é o preço anunciado.
 */
export function quoteFromTopDealPrice(itemId: string, topDealPrice: number, observedAt: string, promotion?: PromotionInfo): PriceQuote | null {
  if (!(topDealPrice > 0)) return null;
  return {
    source: `mercadolivre:/seller-promotions (top_deal_price) ${itemId}`,
    observedAt,
    amountBRL: topDealPrice,
    regularAmountBRL: null,
    promotion: promotion ?? null,
    knownConditions: ["loyalty_level", "login", "time_window"],
    possibleVariations: ["coupon", "payment_method", "region"],
    finalPriceConfirmedAtStore: true,
    shippingIncluded: false,
  };
}
