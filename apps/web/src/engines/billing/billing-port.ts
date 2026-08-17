/**
 * Billing · Porta de pagamento (Fase 10 → Missão Final Stripe)
 * Abstrai o provedor (Stripe / Mercado Pago). Nenhuma chave no codigo.
 */
export type BillingInterval = "monthly" | "yearly";

export interface CheckoutSession {
  checkoutUrl: string | null;
  provider: string;
}

export interface CheckoutOptions {
  /** "monthly" usa STRIPE_PRICE_BRL_MONTHLY; "yearly" usa STRIPE_PRICE_BRL_YEARLY. */
  interval: BillingInterval;
  /** Origem (https://…) usada para montar success_url/cancel_url. */
  origin: string;
  /** E-mail da sessão autenticada (opcional) — só pré-preenche o Checkout. */
  email?: string | null;
}

export interface BillingPort {
  readonly available: boolean;
  /** Cria uma sessao de checkout para o plano Fusion Shopping Passport. */
  createCheckout(userRef: string, options: CheckoutOptions): Promise<CheckoutSession>;
}
