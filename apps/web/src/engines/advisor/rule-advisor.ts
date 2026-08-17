import type { PurchaseIntent } from "@/engines/intent/types";
import type { Product } from "@/engines/product-index/types";
import type { RulePack, RuleAdvisorResult } from "./types";
import { tvPack } from "./rule-packs/tv";
import { gamingChairPack } from "./rule-packs/gaming-chair";
import { ssdPack } from "./rule-packs/ssd";
import { notebookPack } from "./rule-packs/notebook";

// Mais específico primeiro — na prática as categorias não colidem, mas a
// ordem deixa a biblioteca pronta pra crescer sem ambiguidade.
const PACKS: RulePack[] = [tvPack, gamingChairPack, ssdPack, notebookPack];

/**
 * Rule Advisor (plano gratuito): 100% determinístico, síncrono, zero IA,
 * zero chamada de rede. Só lê intent+candidates já produzidos pelos motores
 * existentes — nunca os altera.
 */
export class RuleAdvisor {
  evaluate(intent: PurchaseIntent, candidates: Product[]): RuleAdvisorResult | null {
    for (const pack of PACKS) {
      if (pack.matches(intent, candidates)) return pack.evaluate(intent, candidates);
    }
    return null;
  }
}

export const ruleAdvisor = new RuleAdvisor();
