/**
 * Fusion Intent Clarification Engine™ · Construtor de perguntas
 * Varia o tom (nunca repete a mesma frase sempre) de forma DETERMINÍSTICA —
 * mesmo texto de entrada sempre produz a mesma variação (testável), mas
 * categorias diferentes (ou o mesmo texto em momentos diferentes da tabela)
 * podem soar diferentes. Nunca usa GPT.
 */
import type { CategoryRule, ClarificationOption, ClarificationQuestion, MemoryHint } from "./types";

/** Hash simples e estável (não-criptográfico) só para escolher a variação do prompt. */
function stableIndex(text: string, modulo: number): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return modulo > 0 ? h % modulo : 0;
}

/** Nota de memória (Objetivo 2) — só quando há sinal REAL e aplicável; nunca fabricada. */
function buildMemoryNote(rule: CategoryRule, memoryHint: MemoryHint | null | undefined, firstOption: ClarificationOption): string | undefined {
  if (!memoryHint || !rule.familyHints || rule.familyHints.length === 0) return undefined;
  const haystack = [...memoryHint.categories, ...memoryHint.brands].map((s) => s.toLowerCase());
  if (haystack.length === 0) return undefined;
  const matched = rule.familyHints.some((hint) => haystack.some((h) => h.includes(hint)));
  if (!matched) return undefined;
  const topCategory = memoryHint.categories[0];
  return topCategory
    ? `Percebi que você normalmente procura ${topCategory.toLowerCase()}. Quer que eu já procure ${firstOption.label}?`
    : undefined;
}

export function buildQuestion(rule: CategoryRule, rawText: string, memoryHint?: MemoryHint | null): ClarificationQuestion {
  const prompt = rule.prompts[stableIndex(rawText, rule.prompts.length)] ?? rule.prompts[0];
  return {
    categoryKey: rule.key,
    prompt,
    options: rule.options,
    memoryNote: buildMemoryNote(rule, memoryHint, rule.options[0]),
  };
}
