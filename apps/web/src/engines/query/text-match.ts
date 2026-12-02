/**
 * Text Match · primitivo central de correspondência por palavra (Auditoria
 * Estrutural de Matching)
 *
 * Substitui QUALQUER `.includes()`/`contains` usado para decidir se um TERMO
 * (categoria, marca, tipo de produto, marcador de mídia/acessório) está
 * PRESENTE em um texto livre (título, descrição, categoria de produto).
 *
 * Causa raiz que este módulo elimina: `.includes()` é substring puro — "rap"
 * (gênero musical) é literalmente uma substring de "G-RAP-hics", "mae" é
 * substring de "Maestro". Nenhum desses são a mesma palavra.
 *
 * Regra de fronteira: um TERMO bate quando é cercado por um destes limites,
 * dos dois lados:
 *   - início/fim da string;
 *   - caractere não-alfanumérico (espaço, hífen, pontuação);
 *   - transição letra↔dígito (ex.: "rtx" seguido de "4060" sem espaço, ou
 *     "ddr4" seguido de "l" em "ddr4l" — comum em códigos de produto reais:
 *     RTX4060, DDR4L, iPhone15, USB2).
 * Isso reconhece singular/plural comum (+s), variações com/sem espaço/hífen,
 * e sufixos de revisão colados a specs — sem nunca deixar um termo curto
 * (RAM, TV, PC, GPU) casar no MEIO de uma palavra maior (program, ativa,
 * especial, Graphics).
 *
 * NÃO é para identificadores técnicos opacos (SKU, URL completa, chave de
 * API) — ali substring pode ser desejado de propósito; isso continua sendo
 * decisão explícita de quem chama (ver INTENTIONAL SUBSTRING no relatório).
 */
import { BRANDS } from "./lexicon";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Fronteira de INÍCIO: início da string, não-alfanumérico, ou dígito->letra (para o termo começar). */
function startBoundary(term: string): string {
  return /^\d/.test(term) ? "(?:^|[^a-z0-9]|(?<=[a-z]))" : "(?:^|[^a-z0-9]|(?<=\\d))";
}

/** Fronteira de FIM: fim da string, não-alfanumérico, plural "s", ou letra<->dígito (para specs coladas). */
function endBoundary(term: string): string {
  if (/\d$/.test(term)) return "(?:s|[a-z])?(?:[^a-z0-9]|$)";
  return "s?(?:[^a-z0-9]|(?=\\d)|$)";
}

/** Compila (e cacheia) o regex de fronteira para um termo — evita recompilar a cada chamada em loops grandes. */
const patternCache = new Map<string, RegExp>();

function patternFor(term: string): RegExp {
  const cached = patternCache.get(term);
  if (cached) return cached;
  const body = escapeRegExp(term).replace(/\s+/g, "\\s+");
  const pattern = new RegExp(`${startBoundary(term)}${body}${endBoundary(term)}`, "i");
  patternCache.set(term, pattern);
  return pattern;
}

/** Verdadeiro se `term` aparece em `text` respeitando fronteira de palavra/spec. Espera texto já normalizado (deaccent+lowercase) — não normaliza sozinho. */
export function hasWord(text: string, term: string): boolean {
  if (!term) return false;
  return patternFor(term).test(text);
}

/** Primeiro termo de `terms` que aparece em `text`, ou null. */
export function findWord(text: string, terms: readonly string[]): string | null {
  for (const term of terms) if (hasWord(text, term)) return term;
  return null;
}

/** Todos os termos de `terms` que aparecem em `text`. */
export function matchingWords(text: string, terms: readonly string[]): string[] {
  return terms.filter((term) => hasWord(text, term));
}

/**
 * Reconhece uma FRASE (multi-palavra) mesmo com as palavras em ORDEM
 * DIFERENTE ou não-adjacentes — resolve a causa raiz do bug real de produção
 * "aspirador robô": a regra exigia a frase exata "robot vacuum", mas o
 * título dizia "Vacuum Cleaning Robot" (mesmas palavras, ordem diferente) e
 * era rejeitado. Cada palavra da frase ainda precisa bater com fronteira
 * (via hasWord) — isto não reintroduz risco de substring, só remove a
 * exigência de ADJACÊNCIA/ORDEM. Frase de 1 palavra só é `hasWord` normal.
 */
export function unorderedPhraseMatch(text: string, phrase: string): boolean {
  const words = phrase.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return hasWord(text, phrase);
  return words.every((w) => hasWord(text, w));
}

/** Primeira frase de `phrases` cujas palavras TODAS aparecem em `text` (qualquer ordem). */
export function findPhrase(text: string, phrases: readonly string[]): string | null {
  for (const p of phrases) if (unorderedPhraseMatch(text, p)) return p;
  return null;
}

/** Todas as frases de `phrases` cujas palavras aparecem (qualquer ordem) em `text`. */
export function matchingPhrases(text: string, phrases: readonly string[]): string[] {
  return phrases.filter((p) => unorderedPhraseMatch(text, p));
}

/**
 * Código de modelo com afixo de loja (Cobertura de Busca, 02/12/2026):
 * "520bt" casa com "T520BTB" (JBL Tune 520BT preto = T520BT + B). Só para
 * códigos com letra E dígito e 4+ caracteres, e no máximo UMA letra antes e
 * UMA depois — "s24" (curto) nunca casa com "s24fe", e sufixo numérico
 * ("520bt2") nunca casa.
 */
export function modelCodeIn(text: string, token: string): boolean {
  const t = token.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (t.length < 4 || !/[a-z]/.test(t) || !/\d/.test(t)) return false;
  const words = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/);
  return words.some((w) => {
    const i = w.indexOf(t);
    if (i < 0) return false;
    const pre = w.slice(0, i);
    const suf = w.slice(i + t.length);
    return pre.length <= 1 && suf.length <= 1 && /^[a-z]*$/.test(pre) && /^[a-z]*$/.test(suf);
  });
}

const LEAD_SKIP = new Set([
  "a", "o", "um", "uma", "de", "do", "da", "para", "pra", "com", "quero", "comprar", "procuro", "melhor",
  "novo", "nova", "original", "oficial", "lancamento", "promocao", "oferta", "infantil", "masculino",
  "masculina", "feminino", "feminina", "unissex", "kit",
]);
function leadWord(text: string): string | null {
  const words = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/);
  return words.find((w) => w.length > 0 && !LEAD_SKIP.has(w)) ?? null;
}
const singular = (w: string) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);

/**
 * O título COMEÇA pelo produto pedido? (Cobertura de Busca, 02/12/2026)
 * Então palavras de acessório mais adiante descrevem o próprio produto:
 * "Relógio … Pulseira Silicone", "Relógio … Caixa Aço", "Tênis … Cadarço",
 * "Console Playstation 5 … Controle". Não vale quando a consulta começa pela
 * marca ("Nike tênis" × "Nike Cadarço") — a marca não diz o que é o produto.
 */
export function titleLeadsWithQueryProduct(queryText: string, title: string, brandNames: string[] = []): boolean {
  const q = leadWord(queryText);
  const t = leadWord(title);
  if (!q || !t || q.length < 3 || /\d/.test(q)) return false;
  const brands = brandNames.map((b) => leadWord(b)).filter(Boolean);
  if (brands.includes(q) || BRANDS.has(q)) return false;
  return singular(q) === singular(t);
}
