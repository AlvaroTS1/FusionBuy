/**
 * Decision Engine · Verbalizacao opcional (Sprint 4)
 * O GPT NAO decide. Aqui ele apenas reescreve, em linguagem natural, uma decisao
 * que JA foi tomada de forma deterministica pelo Fusion. Se nao houver LLM, a
 * decisao permanece perfeitamente utilizavel pelas justificativas deterministicas.
 */
import type { LlmPort } from "@/engines/gpt/llm-port";
import type { DecisionResult } from "./types";

/** Monta um prompt factual — apenas os fatos ja decididos, sem espaco para inventar. */
export function buildDecisionPrompt(decision: DecisionResult): string {
  const lines: string[] = [];
  lines.push("Reescreva esta decisao de compra como um especialista, em 2-3 frases, sem inventar dados:");
  if (decision.main) lines.push(`- Recomendacao: ${decision.main.product.title} — ${decision.main.justification}`);
  if (decision.economic) lines.push(`- Economica: ${decision.economic.product.title} — ${decision.economic.justification}`);
  if (decision.premium) lines.push(`- Premium: ${decision.premium.product.title} — ${decision.premium.justification}`);
  if (decision.eliminated.total > 0) {
    const reasons = decision.eliminated.reasons.map((r) => `${r.count} ${r.reason}`).join("; ");
    lines.push(`- Descartados: ${decision.eliminated.total} (${reasons}).`);
  }
  return lines.join("\n");
}

/** Devolve a versao em linguagem natural, ou null se a LLM estiver indisponivel. */
export async function explainDecision(decision: DecisionResult, llm: LlmPort): Promise<string | null> {
  if (!llm.available || !decision.main) return null;
  return llm.summarize(buildDecisionPrompt(decision));
}
