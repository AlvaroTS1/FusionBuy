/**
 * Intelligent Query Engine · Números e orçamento (determinístico)
 * Extrai orçamento tanto em dígitos ("R$ 1.299,90", "até 500", "3000 reais")
 * quanto por extenso ("três mil reais", "mil e quinhentos").
 */
import { deaccentLower } from "./normalize";

const UNITS: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6,
  sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14,
  catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
  oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300,
  quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800,
  novecentos: 900,
};

/** Converte uma sequência de palavras-número em um inteiro (subconjunto pt-BR). */
export function wordsToNumber(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let matched = false;

  for (const w of words) {
    if (w === "e") continue;
    if (w === "mil") {
      current = current === 0 ? 1 : current;
      total += current * 1000;
      current = 0;
      matched = true;
      continue;
    }
    if (w === "milhao" || w === "milhoes") {
      current = current === 0 ? 1 : current;
      total += current * 1_000_000;
      current = 0;
      matched = true;
      continue;
    }
    if (w in UNITS) {
      current += UNITS[w];
      matched = true;
      continue;
    }
    // token não numérico interrompe a sequência
    break;
  }
  if (!matched) return null;
  return total + current;
}

/** Normaliza "1.299,90" / "1500" / "1,5 mil" para número. */
function parseDigits(raw: string): number | null {
  const cleaned = raw.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export interface Budget {
  max: number | null;
  min: number | null;
}

/** Extrai orçamento de um texto (recebe o texto CRU; normaliza internamente). */
/**
 * Remove do texto as expressões de orçamento que `extractBudget` reconhece
 * ("até 500", "R$ 3.000", "500 reais", "acima de 200", "de 200 a 500 reais").
 * O orçamento é FILTRO DE PREÇO, não palavra do produto: sem isto os tokens
 * levavam "500"/"000" para as palavras-chave (teste antigo "reais/ate/500",
 * que falhava desde o commit inicial). Medidas ("50 polegadas", "4 litros")
 * não são tocadas.
 */
export function stripBudgetText(text: string): string {
  return deaccentLower(text)
    .replace(/\bde\s+r?\$?\s*[\d.,]+\s+a\s+r?\$?\s*[\d.,]+\s*(reais|mil)?\b/g, " ")
    .replace(/(?:\bate\b|\bno maximo\b|\bmaximo de\b|\bno max\b|\babaixo de\b|\bmenos de\b|\bacima de\b|\ba partir de\b|\bno minimo\b|\bmais de\b)\s*r?\$?\s*[\d.,]+\s*(reais|mil)?/g, " ")
    .replace(/r\$\s*[\d.,]+\s*(reais|mil)?/g, " ")
    .replace(/\b[\d.,]+\s*reais\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractBudget(text: string): Budget {
  const t = deaccentLower(text);
  let max: number | null = null;
  let min: number | null = null;

  // 1) Dígitos: "ate 500", "no maximo 500", "R$ 1.299,90", "3000 reais"
  const ateDig = t.match(/(?:ate|no maximo|maximo de|no max)\s*r?\$?\s*([\d.,]+)/);
  const acimaDig = t.match(/(?:acima de|a partir de|no minimo|mais de)\s*r?\$?\s*([\d.,]+)/);
  const genericDig = t.match(/r\$\s*([\d.,]+)/) || t.match(/([\d.,]+)\s*reais/);

  if (ateDig) max = parseDigits(ateDig[1]);
  if (acimaDig) min = parseDigits(acimaDig[1]);
  if (max == null && min == null && genericDig) max = parseDigits(genericDig[1]);

  // 2) Por extenso: "ate tres mil reais", "mil e quinhentos"
  if (max == null && min == null) {
    const words = t.replace(/[^a-z0-9\s]/g, " ").split(/\s+/);
    const idx = words.findIndex((w) => w in UNITS || w === "mil" || w === "milhao");
    if (idx >= 0) {
      const seq = words.slice(idx).filter((w, i) => i === 0 || w in UNITS || w === "mil" || w === "milhao" || w === "milhoes" || w === "e");
      const val = wordsToNumber(seq);
      if (val && val > 0) {
        // "acima de/a partir de" antes da sequência indica mínimo; senão, máximo.
        const before = words.slice(0, idx).join(" ");
        if (/acima|partir|minimo|mais de/.test(before)) min = val;
        else max = val;
      }
    }
  }

  return { max, min };
}
