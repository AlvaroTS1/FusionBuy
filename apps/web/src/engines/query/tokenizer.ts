/**
 * Intelligent Query Engine · Tokenização + matching por palavra inteira
 * Substitui definitivamente o contains() por word-boundaries reais:
 * ambos os lados (consulta e produto) passam pelo MESMO pipeline canônico,
 * e o casamento é por interseção de tokens (igualdade exata de token).
 */
import { normalize } from "./normalize";
import {
  CATEGORY_OF,
  NUMBER_WORDS,
  PHRASE_SYNONYMS,
  PLURAL_INVARIANT,
  STOPWORDS,
  TOKEN_SYNONYMS,
} from "./lexicon";

/** Singularização heurística pt-BR (aplicada simetricamente aos dois lados). */
export function singularize(token: string): string {
  if (PLURAL_INVARIANT.has(token)) return token;
  if (token.length <= 3) return token;
  if (token.endsWith("oes") || token.endsWith("aes")) return token.slice(0, -3) + "ao";
  if (token.endsWith("ns")) return token.slice(0, -2) + "m";
  if (token.endsWith("eis")) return token.slice(0, -3) + "el";
  if (token.endsWith("es") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("s")) return token.slice(0, -1);
  return token;
}

/** Aplica sinônimos de frase (multi-palavra) sobre a string já normalizada. */
export function applyPhraseSynonyms(normalized: string): string {
  let out = normalized;
  for (const [pattern, replacement] of PHRASE_SYNONYMS) out = out.replace(pattern, replacement);
  return out;
}

/** Canonicaliza um único token: sinônimo -> singular. */
function canonicalizeToken(token: string): string {
  const syn = TOKEN_SYNONYMS[token] ?? token;
  return singularize(syn);
}

/**
 * Produz os tokens canônicos de um texto (consulta OU produto):
 * normaliza -> sinônimos de frase -> tokeniza -> remove stopwords/números ->
 * sinônimo de token -> singular -> deduplica.
 */
export function canonicalTokens(text: string): string[] {
  const base = applyPhraseSynonyms(normalize(text));
  if (!base) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of base.split(" ")) {
    if (!raw || raw.length < 2) continue;
    if (STOPWORDS.has(raw)) continue;
    if (NUMBER_WORDS.has(raw)) continue; // números POR EXTENSO ("mil", "cem") viram orçamento, não termo de busca
    // Reconstrução do núcleo de busca: números em ALGARISMO NÃO são mais
    // descartados incondicionalmente. Bug estrutural real encontrado nesta
    // fase — "iPhone 15" e "iPhone 13" produziam o MESMO conjunto de tokens
    // canônicos (["iphone"]), porque QUALQUER token puramente numérico era
    // tratado como "deve ser orçamento". Isso destruía a distinção de
    // modelo/spec em qualquer consulta com número solto: "iPhone 15",
    // "RTX 4060" (com espaço; sem espaço "rtx4060" sobrevivia por não ser
    // dígito puro), "PS5", "DDR4" com espaço, etc. A extração de orçamento
    // (budgetMax/budgetMin) já roda separada, com seus próprios sinais
    // (R$, "reais", "até", "menos de") — não depende de canonicalTokens
    // descartar o número aqui. Manter o dígito como token é inofensivo pra
    // queries de orçamento puro (vira um termo extra que não bate em nada,
    // sem penalizar — ausência de match não rejeita, só não pontua) e
    // corrige a perda real de informação de modelo/spec.
    const canon = canonicalizeToken(raw);
    if (!canon || STOPWORDS.has(canon)) continue;
    if (!seen.has(canon)) {
      seen.add(canon);
      out.push(canon);
    }
    // "RTX4060" (colado) e "RTX 4060" (espaçado) precisam virar o MESMO
    // conjunto de tokens (Reconstrução do núcleo — Normalização): um título
    // real pode grafar de qualquer um dos dois jeitos. hasWord já reconhece
    // a fronteira letra->dígito dentro de UM token ("rtx" dentro de
    // "rtx4060"), mas o RETRIEVAL/tier trabalha com tokens JÁ separados —
    // "rtx4060" nunca vira ["rtx","4060"] sozinho. Emite os dois pedaços
    // como tokens ADICIONAIS (nunca substitui o glued original, que
    // continua útil quando o catálogo também gruda) quando o sufixo
    // numérico tem 2+ dígitos (specs reais tipo 4060/4070/850, não ruído
    // de 1 dígito tipo "m2"/"4k").
    const glued = canon.match(/^([a-z]{2,})(\d{2,})$/);
    if (glued) {
      const [, prefix, digits] = glued;
      if (!seen.has(prefix)) { seen.add(prefix); out.push(prefix); }
      if (!seen.has(digits)) { seen.add(digits); out.push(digits); }
    }
  }
  return out;
}

/** Conjunto de tokens de um produto/consulta, para casamento O(1). */
export function tokenSet(text: string): Set<string> {
  return new Set(canonicalTokens(text));
}

/** Casamento por palavra inteira: quantos tokens da consulta existem no produto. */
export function overlap(queryTokens: string[], productTokens: Set<string>): number {
  let n = 0;
  for (const t of queryTokens) if (productTokens.has(t)) n++;
  return n;
}

/** Categoria inferida a partir dos tokens canônicos (primeira ocorrência). */
export function categoryFromTokens(tokens: string[]): string | null {
  for (const t of tokens) if (CATEGORY_OF[t]) return CATEGORY_OF[t];
  return null;
}

/**
 * Query Canônica (Fase 18): UM único mecanismo de deduplicação de keywords,
 * usado tanto na saída do Intent Engine (fonte da verdade) quanto no
 * retrieval — nunca reimplementado em paralelo. Resolve a causa raiz de
 * "máquina de lavar" e "maquina de lavar" produzirem comportamento
 * diferente: antes, o Intent Engine devolvia keywords com/sem forma
 * acentuada dependendo de como o USUÁRIO digitou (a LLM ecoa a grafia
 * observada), e cada consumidor via um array ligeiramente diferente. Com
 * fonte da verdade única, qualquer variação de acento/hífen/singular-plural
 * na entrada do usuário converge pro MESMO conjunto de keywords antes de
 * qualquer outro estágio do pipeline rodar.
 *
 * Duas regras, ambas symmétricas e sem lista de exceção por palavra:
 * 1) keyword de 1 palavra cujos tokens já estão TODOS contidos em outro
 *    keyword mais longo é redundante (a frase mais longa já cobre).
 * 2) keywords com o MESMO conjunto de tokens canônicos (ex.: "mecânico" e
 *    "mecanico") são a mesma coisa — mantém só a primeira ocorrência.
 */
export function canonicalizeKeywords(rawKeywords: readonly string[]): string[] {
  const normalized = rawKeywords.map((k) => k.replace(/-/g, " ")).filter((k) => k.trim().length > 0);
  const seenTokenSets = new Set<string>();
  return normalized.filter((k) => {
    const kTokens = canonicalTokens(k);
    if (kTokens.length === 0) return true;
    const tokenKey = [...kTokens].sort().join(" ");
    if (seenTokenSets.has(tokenKey)) return false;
    // Só considera "other" mais longo quando é uma FRASE de verdade
    // (múltiplas palavras no texto original) — nunca quando o comprimento
    // extra vem só da divisão interna glued->split ("rtx4060" agora também
    // produz os tokens "rtx"+"4060", mas isso não torna "rtx" ou "4060"
    // redundantes como keyword AUTÔNOMO: cada um continua sendo uma
    // alternativa útil no retrieval quando o catálogo escreve com espaço).
    const isSupersededByLonger = normalized.some((other) => {
      if (other === k) return false;
      if (!other.includes(" ")) return false;
      const otherTokens = canonicalTokens(other);
      return otherTokens.length > kTokens.length && kTokens.every((t) => otherTokens.includes(t));
    });
    if (isSupersededByLonger) return false;
    seenTokenSets.add(tokenKey);
    return true;
  });
}
