/**
 * Fusion Intent Clarification Engine™ (Sprint — Objetivos 1, 2, 3)
 * Motor 100% novo, desacoplado, determinístico (zero GPT). Roda ANTES do
 * Query/Intent Engine — não os importa, não depende deles, não pode quebrar
 * nenhum contrato existente (só lê o texto bruto do usuário).
 *
 * Fluxo:
 *   texto do usuário -> detectAmbiguity() -> claro? segue normalmente
 *                                          -> ambíguo? devolve a pergunta
 *
 * Integração com o Memory Engine (Objetivo 2) é OPCIONAL e só por contrato
 * (MemoryHint) — nunca importa a classe concreta do Memory Engine.
 */
import { detectAmbiguity } from "./ambiguity-detector";
import { buildQuestion } from "./question-builder";
import { clarificationMetrics } from "./metrics";
import type { ClarificationResult, MemoryHint } from "./types";

export function clarify(rawText: string, memoryHint?: MemoryHint | null): ClarificationResult {
  const match = detectAmbiguity(rawText);

  switch (match.kind) {
    case "clear":
      clarificationMetrics.record("IntentClarified", { reason: "clear" });
      return { needsClarification: false, reason: "clear" };
    case "too_short":
      // Reservado para extensão futura; hoje não interrompe a busca (o
      // Query Engine já lida bem com consultas vazias/curtas sem quebrar).
      clarificationMetrics.record("IntentClarified", { reason: "too_short" });
      return { needsClarification: false, reason: "clear" };
    case "category": {
      clarificationMetrics.record("IntentAmbiguous", { categoryKey: match.rule.key, reason: "known_ambiguous_category" });
      clarificationMetrics.record("ClarificationRequested", { categoryKey: match.rule.key });
      return {
        needsClarification: true,
        question: buildQuestion(match.rule, rawText, memoryHint),
        reason: "known_ambiguous_category",
      };
    }
    case "brand_term": {
      clarificationMetrics.record("IntentAmbiguous", { categoryKey: match.rule.key, reason: "ambiguous_brand_term" });
      clarificationMetrics.record("ClarificationRequested", { categoryKey: match.rule.key });
      return {
        needsClarification: true,
        question: buildQuestion(match.rule, rawText, memoryHint),
        reason: "ambiguous_brand_term",
      };
    }
  }
}

/** Chamado pelo cliente quando o usuário escolhe uma opção (Objetivo 10). */
export function recordClarificationCompleted(categoryKey: string): void {
  clarificationMetrics.record("ClarificationCompleted", { categoryKey });
}
