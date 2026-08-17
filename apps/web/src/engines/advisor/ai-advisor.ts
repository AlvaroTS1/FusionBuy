import { bestPrice, type Product } from "@/engines/product-index/types";
import type { PurchaseIntent } from "@/engines/intent/types";
import type { LlmPort } from "@/engines/gpt/llm-port";
import type { AiAdvisor, AiAdvisorResult, RuleAdvisorResult } from "./types";

function buildPrompt(intent: PurchaseIntent, candidates: Product[], ruleResult: RuleAdvisorResult | null): string {
  const top = candidates
    .slice(0, 6)
    .map((p, i) => `${i + 1}. ${p.title} — R$${bestPrice(p).toFixed(2)} — nota ${p.rating.toFixed(1)} (${p.ratingCount} avaliações)`)
    .join("\n");
  const checklist = ruleResult && ruleResult.checklist.length > 0
    ? `\nPontos técnicos relevantes para esta compra: ${ruleResult.checklist.map((c) => c.label).join(", ")}.`
    : "";

  return [
    `O usuário está buscando: "${intent.rawText}".`,
    `Produtos encontrados:\n${top}`,
    checklist,
    "",
    "Escreva uma análise curta e útil em português cobrindo: vantagens e desvantagens das opções, uma comparação direta entre elas, quando vale a pena comprar, qual é a melhor escolha e possíveis alternativas. Seja direto e nunca invente especificação que não esteja nos títulos acima.",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Passport — reaproveita o MESMO LlmPort já usado pelo Decision Engine
 * (explainDecision), gated pela MESMA config.llm.enabled: zero integração
 * de IA nova, só uma camada de composição por cima do que já existe.
 */
export class LlmAiAdvisor implements AiAdvisor {
  readonly tier = "passport" as const;

  constructor(private readonly llm: LlmPort) {}

  get available(): boolean {
    return this.llm.available;
  }

  async analyze(intent: PurchaseIntent, candidates: Product[], ruleResult: RuleAdvisorResult | null): Promise<AiAdvisorResult | null> {
    if (!this.llm.available || candidates.length === 0) return null;
    const text = await this.llm.summarize(buildPrompt(intent, candidates, ruleResult));
    return text ? { text } : null;
  }
}
