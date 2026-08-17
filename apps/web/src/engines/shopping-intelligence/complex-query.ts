/**
 * Shopping Intelligence Engine™ · Detector de consulta complexa (Objetivo 12)
 * Decide SE vale a pena gastar uma chamada de LLM — nunca decide o quê
 * comprar. Puramente heurístico/determinístico, zero custo de rede.
 *
 * Critério: a consulta só é "complexa" quando tem MÚLTIPLOS sinais de
 * restrição (finalidade + orçamento/comparação + qualificador técnico) numa
 * frase natural longa — exatamente os exemplos dados na Sprint ("PC para
 * Unreal Engine 6 até 8 mil", "câmera para casamento em ambiente escuro",
 * "notebook parecido com MacBook mas mais barato"). Consultas curtas (as que
 * o Intent Clarification Engine e o Query Engine já resolvem bem) NUNCA
 * disparam isso — evita gasto de LLM onde regras já bastam.
 */
import { canonicalTokens } from "@/engines/query/tokenizer";
import { hasWord } from "@/engines/query/text-match";

// Limiar deliberadamente alto: consultas curtas (as que o Intent
// Clarification Engine e o Query Engine já resolvem bem) nunca chegam nem
// perto disso. É um heurístico simples e ajustável — não uma ciência exata.
const MIN_WORD_COUNT = 10;
const COMPARISON_WORDS = ["parecido", "similar", "tipo", "estilo", "mas", "porem", "porém"];
const CONSTRAINT_WORDS = ["para", "rodar", "gastando", "orcamento", "orçamento", "ambiente", "situacao", "situação"];

export function isComplexQuery(rawText: string): boolean {
  const words = rawText.trim().split(/\s+/).filter(Boolean);
  if (words.length < MIN_WORD_COUNT) return false;

  const lower = rawText.toLowerCase();
  // hasWord (fronteira de palavra), não .includes(): "mas" é substring de
  // "máscara"/"mastro", "para" é substring de "parafuso"/"parabéns" — sem
  // fronteira, qualquer frase longa mencionando esses objetos disparava LLM
  // à toa.
  const hasComparison = COMPARISON_WORDS.some((w) => hasWord(lower, w));
  const hasConstraint = CONSTRAINT_WORDS.some((w) => hasWord(lower, w));
  const hasBudgetNumber = /\d/.test(rawText);

  // Frase já longa (10+ palavras) + pelo menos 1 sinal de restrição/comparação
  // real — o comprimento sozinho já filtra a maioria das consultas simples.
  if (!hasComparison && !hasConstraint && !hasBudgetNumber) return false;

  // Se já tem poucos tokens de busca reais (ex.: muita conjunção/stopword),
  // ainda vale a pena — o ponto é a AMBIGUIDADE da frase, não o vocabulário.
  const tokens = canonicalTokens(rawText);
  return tokens.length >= 3;
}
