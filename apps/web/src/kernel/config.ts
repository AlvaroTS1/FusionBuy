/**
 * Kernel · Config
 * Fonte unica de configuracao, lida de variaveis de ambiente.
 * Nunca lanca por falta de credencial opcional — o app degrada com graca.
 */

function str(key: string, fallback = ""): string {
  const v = process.env[key];
  return v === undefined || v === "" ? fallback : v;
}

export type FlagMode = "auto" | "on" | "off";

function flag(key: string, fallback: FlagMode = "auto"): FlagMode {
  const v = str(key, fallback).toLowerCase();
  return v === "on" || v === "off" || v === "auto" ? (v as FlagMode) : fallback;
}

export const config = {
  env: str("NODE_ENV", "development"),

  database: {
    url: str("DATABASE_URL"),
    get enabled() {
      return this.url.length > 0;
    },
  },

  llm: {
    apiKey: str("OPENAI_API_KEY"),
    model: str("OPENAI_MODEL", "gpt-4o"),
    get enabled() {
      return this.apiKey.length > 0;
    },
  },

  flags: {
    llm: flag("FEATURE_LLM"),
    vision: flag("FEATURE_VISION"),
    // "auto" (RC 1.0): liga sozinho quando as credenciais reais existem no
    // ambiente — mesma filosofia de llm/vision. Sem credencial, continua off.
    auth: flag("FEATURE_AUTH", "auto"),
    subscription: flag("FEATURE_SUBSCRIPTION", "auto"),
  },

  auth: {
    secret: str("AUTH_SECRET"),
    googleId: str("GOOGLE_CLIENT_ID"),
    googleSecret: str("GOOGLE_CLIENT_SECRET"),
    get googleEnabled() {
      return this.googleId.length > 0 && this.googleSecret.length > 0;
    },
  },

  payments: {
    provider: str("PAYMENTS_PROVIDER", "stripe"),
    stripeKey: str("STRIPE_SECRET_KEY"),
    stripePublishableKey: str("STRIPE_PUBLISHABLE_KEY"),
    stripeWebhookSecret: str("STRIPE_WEBHOOK_SECRET"),
    // Preços JÁ criados no dashboard da Stripe — nunca criamos produto/preço via API.
    stripePriceMonthly: str("STRIPE_PRICE_BRL_MONTHLY"),
    stripePriceYearly: str("STRIPE_PRICE_BRL_YEARLY"),
    mercadopagoToken: str("MERCADOPAGO_ACCESS_TOKEN"),
    plan: { name: "Fusion Shopping Passport", priceBRL: 19.9, interval: "month" as const },
  },

  connectors: {
    meliClientId: str("MELI_CLIENT_ID"),
    meliClientSecret: str("MELI_CLIENT_SECRET"),
    meliRefreshToken: str("MELI_REFRESH_TOKEN"),
    googleShoppingKey: str("GOOGLE_SHOPPING_API_KEY"),
  },
} as const;

export type AppConfig = typeof config;
