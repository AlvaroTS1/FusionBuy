/**
 * Kernel · Feature Flags
 * Resolve flags "auto | on | off" contra a disponibilidade real de dependencias.
 * "auto" liga a capacidade se o pre-requisito existir (ex.: chave da LLM).
 */
import { config, type FlagMode } from "./config";

function resolve(mode: FlagMode, available: boolean): boolean {
  if (mode === "on") return true;
  if (mode === "off") return false;
  return available; // auto
}

export const features = {
  get llm(): boolean {
    return resolve(config.flags.llm, config.llm.enabled);
  },
  get vision(): boolean {
    // Visao usa a mesma LLM multimodal configurada no app.
    return resolve(config.flags.vision, config.llm.enabled);
  },
  get auth(): boolean {
    return resolve(config.flags.auth, config.auth.googleEnabled || Boolean(config.auth.secret));
  },
  get subscription(): boolean {
    const paymentsReady =
      Boolean(config.payments.stripeKey) || Boolean(config.payments.mercadopagoToken);
    return resolve(config.flags.subscription, paymentsReady);
  },
  get database(): boolean {
    return config.database.enabled;
  },
  snapshot() {
    return {
      llm: this.llm,
      vision: this.vision,
      auth: this.auth,
      subscription: this.subscription,
      database: this.database,
    };
  },
};

export type Features = typeof features;
