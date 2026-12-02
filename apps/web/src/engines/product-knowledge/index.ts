/**
 * Product Knowledge Engine (Sprint Vision — Objetivos 6/7/8/9)
 * Extrai conhecimento estruturado e REAL de um texto de produto:
 * categoria, marca, modelo — e detecta combinações impossíveis.
 * 100% determinístico, zero IA. Reaproveita só o normalizador puro da
 * Query Engine (deaccentLower), nada além.
 */
import { deaccentLower } from "@/engines/query/normalize";
import {
  BRAND_MAKES,
  CATEGORY_TOKENS,
  KNOWN_BRANDS,
  MODEL_LINES,
  NON_TECH_BRANDS,
  PC_COMPONENT_MAKERS,
  PC_INTEGRATORS,
  TECH_CATEGORIES,
  type BroadCategory,
} from "./lexicon";

export type { BroadCategory } from "./lexicon";

/** Casa uma chave (1+ palavras) contra o texto normalizado, por palavra inteira. */
function phrasePresent(normalized: string, key: string): boolean {
  const re = new RegExp(`(^|\\s)${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`);
  return re.test(normalized);
}

export interface DetectedModel {
  line: string; // "rtx", "ryzen", "galaxy"...
  full: string; // "rtx 5070 ti", "ryzen 9800x3d" (linha + números/sufixos capturados)
  maker: string;
  category: BroadCategory;
}

export interface ProductKnowledge {
  category: BroadCategory | null;
  categorySource: "token" | "model" | null;
  brand: string | null;
  model: DetectedModel | null;
  /** Combinação impossível detectada (Objetivo 6) — null se plausível. */
  impossible: { reason: string; funny: string } | null;
}

/** Linha mais longa primeiro: "galaxy watch" vence "galaxy". */
const MODEL_LINES_LONGEST_FIRST = Object.entries(MODEL_LINES).sort((a, b) => b[0].length - a[0].length);

/** Palavras que dizem sem ambiguidade QUE aparelho é ("caixa" fica de fora: "iPhone caixa lacrada"). */
const DEVICE_TYPE_TOKENS = ["relogio", "smartwatch", "fone", "headphone", "headset", "tablet", "notebook"];

/** Objetivo 7 — categoria ampla. Modelo tem prioridade sobre token solto. */
export function detectCategory(normalized: string): { category: BroadCategory; source: "token" | "model" } | null {
  for (const [line, info] of MODEL_LINES_LONGEST_FIRST) {
    if (!phrasePresent(normalized, line)) continue;
    // Tipo de aparelho ESCRITO que o fabricante da linha também faz vence a
    // categoria padrão da linha: a consulta chega reescrita como "galaxy
    // relógio" (etapa 3, 02/12/2026) e os Galaxy Watch eram descartados como
    // "não é celular". "Notebook RTX" não muda: NVIDIA não faz notebook.
    const explicit = DEVICE_TYPE_TOKENS.find((t) => phrasePresent(normalized, t) && CATEGORY_TOKENS[t] && CATEGORY_TOKENS[t] !== info.category);
    if (explicit && BRAND_MAKES[info.maker]?.has(CATEGORY_TOKENS[explicit])) return { category: CATEGORY_TOKENS[explicit], source: "token" };
    return { category: info.category, source: "model" };
  }
  // Ordena chaves da mais longa para a mais curta (multi-palavra ganha).
  const keys = Object.keys(CATEGORY_TOKENS).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (phrasePresent(normalized, key)) return { category: CATEGORY_TOKENS[key], source: "token" };
  }
  return null;
}

/**
 * Categoria "estrita": SÓ tokens de categoria (nunca linhas de modelo) e
 * tolerante a plural. Usada para classificar um PRODUTO — um notebook que
 * menciona "RTX 3050" no título continua sendo um notebook, não uma GPU.
 */
export function detectCategoryStrict(text: string): BroadCategory | null {
  const normalized = deaccentLower(text).replace(/\s+/g, " ").trim();
  // Cada palavra + sua forma singular (remove -s / -es).
  const words = new Set<string>();
  for (const w of normalized.split(" ")) {
    if (!w) continue;
    words.add(w);
    if (w.endsWith("es") && w.length > 4) words.add(w.slice(0, -2));
    if (w.endsWith("s") && w.length > 3) words.add(w.slice(0, -1));
  }
  const keys = Object.keys(CATEGORY_TOKENS).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (key.includes(" ")) {
      if (phrasePresent(normalized, key)) return CATEGORY_TOKENS[key];
    } else if (words.has(key)) {
      return CATEGORY_TOKENS[key];
    }
  }
  return null;
}

/** Objetivo 8 — marca conhecida (primeira encontrada). */
export function detectBrand(normalized: string): string | null {
  const keys = [...KNOWN_BRANDS].sort((a, b) => b.length - a.length);
  for (const brand of keys) {
    if (phrasePresent(normalized, brand)) return brand;
  }
  return null;
}

/** Objetivo 9 — linha de modelo + sufixo alfanumérico (RTX 5070 Ti, Ryzen 9800X3D, 990 Pro). */
export function detectModel(normalized: string): DetectedModel | null {
  for (const [line, info] of MODEL_LINES_LONGEST_FIRST) {
    // Captura a linha + até 3 tokens seguintes que contenham dígitos ou sufixos comuns (ti, pro, ultra, max, x3d, gb, tb).
    const re = new RegExp(`(^|\\s)(${line}((?:\\s+[a-z0-9]*\\d[a-z0-9]*|\\s+(?:ti|pro|ultra|max|plus|air|mini|super)){0,3}))`, "i");
    const m = normalized.match(re);
    if (m) {
      return { line, full: m[2].trim().replace(/\s+/g, " "), maker: info.maker, category: info.category };
    }
  }
  return null;
}

/**
 * Objetivo 6 — produto impossível. Uma linha de modelo tem fabricante
 * exclusivo; se aparecer JUNTO de uma marca concorrente que comprovadamente
 * NÃO fabrica aquela categoria (e não é integradora de PC), é impossível.
 */
export function detectImpossible(normalized: string): { reason: string; funny: string } | null {
  // Caso 1 — categoria de tecnologia + marca famosa NÃO-tech (SSD Coca-Cola).
  const cat = detectCategoryStrict(normalized);
  if (cat && TECH_CATEGORIES.has(cat)) {
    for (const nt of NON_TECH_BRANDS) {
      if (phrasePresent(normalized, nt)) {
        const ntName = nt.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("-");
        return {
          reason: `${ntName} não fabrica produtos de tecnologia (${cat}).`,
          funny: `Hmm… ${ntName} fazendo ${cat}? Isso não existe 😄 Me diz a marca de verdade que eu acho pra você.`,
        };
      }
    }
  }

  // Caso 2 — linha de modelo exclusiva de um fabricante + marca incompatível.
  const model = detectModel(normalized);
  if (!model) return null;
  const brand = detectBrand(normalized);
  if (!brand || brand === model.maker) return null;

  const isPcComponentLine = ["nvidia", "amd", "intel"].includes(model.maker);
  let impossible = false;
  if (isPcComponentLine) {
    // Linha de GPU/CPU (RTX/Ryzen): integradora (Dell) e fabricante de
    // componente (Corsair) são legítimas; marca de celular/eletro não.
    if (PC_INTEGRATORS.has(brand) || PC_COMPONENT_MAKERS.has(brand)) return null;
    impossible = true;
  } else {
    // Linha de celular/console/computador (iPhone/PlayStation): impossível se a
    // marca presente comprovadamente NÃO fabrica aquela categoria (iPhone Dell,
    // PlayStation Lenovo — Dell/Lenovo fazem notebook, não celular/console).
    const brandMakes = BRAND_MAKES[brand];
    impossible = Boolean(brandMakes && !brandMakes.has(model.category));
  }

  if (!impossible) return null;
  const lineUpper = model.line.toUpperCase();
  const makerName = model.maker.charAt(0).toUpperCase() + model.maker.slice(1);
  const brandName = brand.charAt(0).toUpperCase() + brand.slice(1);
  return {
    reason: `${lineUpper} é uma linha da ${makerName}; ${brandName} não fabrica esse produto.`,
    funny: `Ó… ${lineUpper} é da ${makerName}, e ${brandName} não faz isso 😅 Acho que os fios se cruzaram aí. Me diz o que você procura de verdade?`,
  };
}

/** Extração completa (Objetivos 6/7/8/9) a partir de um texto de produto. */
export function extractKnowledge(text: string): ProductKnowledge {
  const normalized = deaccentLower(text).replace(/\s+/g, " ").trim();
  const cat = detectCategory(normalized);
  return {
    category: cat?.category ?? null,
    categorySource: cat?.source ?? null,
    brand: detectBrand(normalized),
    model: detectModel(normalized),
    impossible: detectImpossible(normalized),
  };
}
