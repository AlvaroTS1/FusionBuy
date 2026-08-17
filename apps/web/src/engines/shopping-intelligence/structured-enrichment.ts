/**
 * Shopping Intelligence Engine™ · Enriquecimento estruturado (Objetivo 12)
 * Recebe a saída ESTRUTURADA do LlmPort.interpret() (contrato já existente
 * do GPT Engine — não alterado, só consumido) e devolve texto para o Query
 * Engine processar normalmente. Nunca decide nada; nunca texto livre do
 * modelo entra na consulta — só os campos estruturados (keywords/category/
 * brand/priceMax/goal), exatamente como IntentHints já define.
 */
import type { IntentHints } from "@/engines/gpt/llm-port";

export function mergeStructuredHints(baseText: string, hints: IntentHints | null): string {
  if (!hints) return baseText;
  const parts = [baseText];
  if (hints.keywords.length > 0) parts.push(...hints.keywords);
  if (hints.brand) parts.push(hints.brand);
  if (hints.priceMax != null) parts.push(`ate ${Math.round(hints.priceMax)} reais`);
  return parts.join(" ").trim();
}
