/**
 * Intent Engine (Fase 2)
 * Deterministico por padrao (regras). Se a LLM estiver ligada, ela ENRIQUECE
 * o resultado das regras — mas nunca substitui a validacao do sistema.
 */
import { eventBus } from "@/kernel/event-bus";
import { features } from "@/kernel/feature-flags";
import type { LlmPort } from "@/engines/gpt/llm-port";
import { parseByRules } from "./rule-parser";
import { PurchaseIntentSchema, type IntentInput, type PurchaseIntent } from "./types";
import { canonicalizeKeywords } from "@/engines/query/tokenizer";

export class IntentEngine {
  constructor(private readonly llm: LlmPort) {}

  async detect(input: IntentInput): Promise<PurchaseIntent> {
    const combinedText = [input.text, input.imageHint].filter(Boolean).join(" ").trim();

    // 1) Base deterministica — sempre roda.
    const base = parseByRules(combinedText);

    // 2) Enriquecimento opcional pela LLM (nunca decide; so preenche lacunas).
    let intent: PurchaseIntent = base;
    if (features.llm && this.llm.available) {
      const hints = await this.llm.interpret(combinedText);
      if (hints) {
        intent = PurchaseIntentSchema.parse({
          ...base,
          // Query Canônica (Fase 18): mesma deduplicação usada no retrieval,
          // aplicada AQUI — fonte única — para que "máquina de lavar" e
          // "maquina de lavar" produzam o MESMO array de keywords desde a
          // saída do Intent Engine, não só dentro do store.
          keywords: canonicalizeKeywords(Array.from(new Set([...(hints.keywords ?? []), ...base.keywords]))).slice(0, 12),
          category: base.category ?? hints.category ?? null,
          brand: base.brand ?? hints.brand ?? null,
          // Preco: regra tem prioridade (mais confiavel para pt-BR); LLM preenche se faltou.
          priceMax: base.priceMax ?? hints.priceMax ?? null,
          attributes: { ...hints.attributes, ...base.attributes },
          goal: hints.goal ?? base.goal,
          confidence: Math.max(base.confidence, 0.8),
          source: "hybrid",
        });
      }
    }

    eventBus.publish("intent.detected", intent, input.correlationId);
    return intent;
  }
}
