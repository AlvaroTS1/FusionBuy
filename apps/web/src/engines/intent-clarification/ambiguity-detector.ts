/**
 * Fusion Intent Clarification Engine™ · Detector de ambiguidade (Objetivo 3)
 * 100% determinístico, zero IA. Reaproveita SOMENTE utilitários públicos e
 * puros da Query Engine (normalize/canonicalTokens) — mesma leitura que
 * qualquer outro consumidor externo já faz (ex.: normalizer da Awin). Não
 * importa nem depende de nenhuma outra parte do Intent/Query Engine.
 *
 * Duas tabelas, dois pipelines de normalização (de propósito):
 *  - Categorias (ssd, notebook...) usam canonicalTokens (sinônimo+singular),
 *    porque essas palavras já são termos de busca de produto.
 *  - Termos de marca (Apple, Galaxy, Ultra, Air, Pro, Mini) usam apenas
 *    normalize() (sem stopwords/sinônimos): "pro" por exemplo é stopword no
 *    léxico de busca (contração de "para o"), mas aqui é um termo de marca
 *    literal digitado pelo usuário — usar canonicalTokens apagaria "pro"
 *    silenciosamente. normalize() evita essa colisão sem tocar no léxico.
 */
import { canonicalTokens } from "@/engines/query/tokenizer";
import { normalize } from "@/engines/query/normalize";
import { CATEGORY_RULES, BRAND_TERM_RULES } from "./category-rules";
import type { CategoryRule } from "./types";

export type AmbiguityMatch =
  | { kind: "clear" }
  | { kind: "too_short" }
  | { kind: "category"; rule: CategoryRule }
  | { kind: "brand_term"; rule: CategoryRule };

function ruleTriggerTokenSets(rules: readonly CategoryRule[], tokenize: (s: string) => string[]): Array<{ rule: CategoryRule; tokens: string[] }> {
  return rules.flatMap((rule) => rule.triggers.map((t) => ({ rule, tokens: tokenize(t) })).filter((e) => e.tokens.length > 0));
}

const rawTokenize = (s: string) => normalize(s).split(" ").filter(Boolean);

const CATEGORY_TRIGGER_SETS = ruleTriggerTokenSets(CATEGORY_RULES, canonicalTokens);
const BRAND_TRIGGER_SETS = ruleTriggerTokenSets(BRAND_TERM_RULES, rawTokenize);

function sameTokens(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((t) => setB.has(t));
}

/**
 * Decide se a consulta é ambígua o bastante para pedir esclarecimento.
 * Só marca ambíguo quando a consulta é EXATAMENTE a palavra-gatilho (nada
 * além dela) — qualquer token extra (marca, uso, modelo, cor...) já conta
 * como esclarecimento suficiente e a consulta segue normalmente.
 */
export function detectAmbiguity(rawText: string): AmbiguityMatch {
  const rawTokens = rawTokenize(rawText);
  for (const { rule, tokens: triggerTokens } of BRAND_TRIGGER_SETS) {
    if (sameTokens(rawTokens, triggerTokens)) return { kind: "brand_term", rule };
  }

  const tokens = canonicalTokens(rawText);
  if (tokens.length === 0) return { kind: "too_short" };

  for (const { rule, tokens: triggerTokens } of CATEGORY_TRIGGER_SETS) {
    if (sameTokens(tokens, triggerTokens)) return { kind: "category", rule };
  }
  return { kind: "clear" };
}
