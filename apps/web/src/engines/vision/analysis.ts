/**
 * Vision Analysis · Contrato estruturado (Sprint Vision — Objetivos 3/13)
 * A saída da análise de imagem NUNCA é texto livre — é este objeto. O modelo
 * de visão (quando configurado) preenche categoria/marca/modelo/cores/texto/
 * logos + confidence. A partir daqui, o fluxo é idêntico ao de texto:
 * Confidence Engine -> Clarificação -> Query canônica -> Search -> Decision.
 */

export interface VisionAnalysis {
  category: string | null; // ex.: "ssd", "tenis", "notebook"
  subcategory: string | null; // ex.: "nvme", "ultrabook", "console"
  brand: string | null; // ex.: "samsung", "nike"
  line: string | null; // ex.: "latitude", "playstation", "geforce rtx"
  model: string | null; // ex.: "7400", "5070", "nv2"
  version: string | null; // ex.: "ti", "pro", "series x"
  storage: string | null; // ex.: "1tb", "512gb"
  color: string | null; // ex.: "preto", "branco"
  size: string | null; // ex.: "27 pol", "13.3 pol"
  material: string | null; // ex.: "inox", "couro"
  productType: string | null; // ex.: "console", "notebook corporativo"
  visibleText: string[]; // OCR consolidado
  logos: string[]; // logotipos reconhecidos
  importantWords: string[]; // palavras-chave sem ruído, ex.: ["nvme","oled"]
  confidence: number; // 0..1 — confiança do PRÓPRIO modelo de visão
}

export function emptyVisionAnalysis(): VisionAnalysis {
  return {
    category: null,
    subcategory: null,
    brand: null,
    line: null,
    model: null,
    version: null,
    storage: null,
    color: null,
    size: null,
    material: null,
    productType: null,
    visibleText: [],
    logos: [],
    importantWords: [],
    confidence: 0,
  };
}

function pushUnique(parts: string[], value: string | null | undefined) {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return;
  if (!parts.includes(normalized)) parts.push(normalized);
}

function impliesCategory(parts: string[], category: string | null): boolean {
  const haystack = parts.join(" ");
  if (!category) return false;
  if (haystack.includes(category.toLowerCase())) return true;
  if (category.toLowerCase() === "gpu") {
    return /\b(rtx|gtx|geforce|radeon|arc)\b/.test(haystack);
  }
  if (category.toLowerCase() === "placa de video") {
    return /\b(rtx|gtx|geforce|radeon|arc)\b/.test(haystack);
  }
  return false;
}

/**
 * Monta a consulta canônica a partir da análise (Objetivo 3). Ordem
 * determinística: marca -> linha -> modelo -> versão -> armazenamento ->
 * palavras importantes -> categoria útil. Nunca injeta OCR cru.
 */
export function toCanonicalQuery(a: VisionAnalysis): string {
  const parts: string[] = [];
  pushUnique(parts, a.brand);
  pushUnique(parts, a.line);
  pushUnique(parts, a.model);
  pushUnique(parts, a.version);
  pushUnique(parts, a.storage);
  for (const word of a.importantWords) pushUnique(parts, word);
  if (a.category && !impliesCategory(parts, a.category)) pushUnique(parts, a.category);
  return parts.join(" ").trim();
}
