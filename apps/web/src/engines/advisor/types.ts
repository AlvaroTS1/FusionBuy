/**
 * Fusion Buy Advisor Engine — camada NOVA e desacoplada.
 * Recebe a intenção já processada (Intent/Query Engine) e os candidatos já
 * encontrados (Search/Ranking Engine) — nunca decide sozinho, nunca altera
 * os motores existentes. Gratuito = Rule Advisor (100% determinístico, zero
 * IA). Passport = adiciona o AI Advisor por cima dos MESMOS resultados.
 */
import type { PurchaseIntent } from "@/engines/intent/types";
import type { Product } from "@/engines/product-index/types";

export interface RecommendationCard {
  id: string;
  icon: string;
  label: string;
  productId: string;
  reason: string;
}

export interface ChecklistItem {
  key: string;
  label: string;
}

export interface HighlightMatch {
  label: string;
  productIds: string[];
}

export interface RuleAdvisorResult {
  packId: string;
  cards: RecommendationCard[];
  checklist: ChecklistItem[];
  highlights: HighlightMatch[];
}

/** Um "pacote de regras" por categoria/cenário — 100% determinístico, síncrono, sem IA. */
export interface RulePack {
  id: string;
  matches(intent: PurchaseIntent, candidates: Product[]): boolean;
  evaluate(intent: PurchaseIntent, candidates: Product[]): RuleAdvisorResult;
}

export interface AiAdvisorResult {
  text: string;
}

/**
 * Preparado para o futuro: hoje só "passport" tem implementação real
 * (LlmAiAdvisor). "passport_pro" (Personal AI Advisor) fica só na interface —
 * não implementado nesta Sprint, por instrução explícita.
 */
export interface AiAdvisor {
  readonly tier: "passport" | "passport_pro";
  readonly available: boolean;
  analyze(intent: PurchaseIntent, candidates: Product[], ruleResult: RuleAdvisorResult | null): Promise<AiAdvisorResult | null>;
}
