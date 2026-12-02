/**
 * Identidade de produto — "parecido" não é "idêntico".
 *
 * Só declaramos MESMO PRODUTO com prova forte: GTIN válido igual (ou o mesmo
 * produto de catálogo da loja) e nenhuma diferença de condição, quantidade,
 * variante ou kit. Sem essa prova, o veredito é "unconfirmed" — mesmo que
 * título, marca e modelo coincidam. Qualquer diferença objetiva entre
 * atributos conhecidos vira "different", com o motivo.
 */
import type { Product } from "@/engines/product-index/types";
import { deaccentLower } from "@/engines/query/normalize";

export type ItemCondition = "new" | "used" | "refurbished" | "unknown";

export interface ProductIdentity {
  gtin: string | null; // normalizado em 14 dígitos, só se o dígito verificador conferir
  catalogProductId: string | null;
  brand: string | null;
  modelTokens: string[];
  condition: ItemCondition;
  unitCount: number | null; // null = não declarado
  isKit: boolean;
  isAccessory: boolean;
  voltage: "127" | "220" | "bivolt" | null;
  color: string | null;
  size: string | null;
  /** dimensão → valor normalizado (storage em GB, volume em ml, power em W, screen em polegadas, battery em mAh, weight em g). */
  measures: Record<string, number>;
}

export type IdentityVerdict = "same" | "different" | "unconfirmed";

export interface IdentityConflict {
  field: string;
  a: string;
  b: string;
}

export interface IdentityComparison {
  verdict: IdentityVerdict;
  basis: "gtin" | "catalog_product" | null;
  conflicts: IdentityConflict[];
}

// ---------------------------------------------------------------- GTIN

/** GTIN-8/12/13/14 com dígito verificador válido → 14 dígitos; senão null. */
export function normalizeGtin(raw: unknown): string | null {
  if (raw == null) return null;
  const digits = String(raw).replace(/\D/g, "");
  if (![8, 12, 13, 14].includes(digits.length)) return null;
  if (/^0+$/.test(digits)) return null;
  const padded = digits.padStart(14, "0");
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(padded[i]) * (i % 2 === 0 ? 3 : 1);
  const check = (10 - (sum % 10)) % 10;
  return check === Number(padded[13]) ? padded : null;
}

// ---------------------------------------------------------------- extração

const COLORS = [
  "preto", "branco", "prata", "cinza", "grafite", "azul", "vermelho", "rosa", "verde", "dourado",
  "amarelo", "roxo", "lilas", "laranja", "bege", "marrom", "vinho", "titanio", "champagne", "nude",
];
const ACCESSORY = /\b(capa|capinha|pelicula|case|suporte|refil|compativel|acessorio|cabo para|carregador para|pulseira para)\b/;
const KIT = /\b(kit|combo|pack|conjunto|jogo de|par de)\b/;

function attr(p: Product, ...keys: string[]): string | null {
  for (const [k, v] of Object.entries(p.attributes ?? {})) {
    if (keys.includes(deaccentLower(k))) return String(v);
  }
  return null;
}

function unitCountOf(t: string): number | null {
  const m =
    t.match(/\b(?:kit|pack|combo|conjunto|caixa)\s*(?:com|c\/)?\s*(\d{1,3})\b/) ??
    t.match(/\bc\/\s*(\d{1,3})\s*(?:un|unid|unidades|pecas|pcs)?\b/) ??
    t.match(/\b(\d{1,3})\s*(?:un|unid|unidades|pecas|pcs)\b/) ??
    t.match(/\b(\d{1,3})\s*x\s*(?=[a-z])/);
  if (m) return Number(m[1]);
  if (/\bpar de\b/.test(t)) return 2;
  return null;
}

function measuresOf(t: string): Record<string, number> {
  const out: Record<string, number> = {};
  const re = /(\d+(?:[.,]\d+)?)\s*(tb|gb|ml|litros?|l|kg|g|mah|w|polegadas|pol|")(?![a-z])/g;
  for (const m of t.matchAll(re)) {
    const n = Number(m[1].replace(",", "."));
    const u = m[2];
    if (u === "tb") out.storage ??= n * 1024;
    else if (u === "gb") out.storage ??= n;
    else if (u === "ml") out.volume ??= n;
    else if (u === "l" || u.startsWith("litro")) out.volume ??= n * 1000;
    else if (u === "kg") out.weight ??= n * 1000;
    else if (u === "g") out.weight ??= n;
    else if (u === "mah") out.battery ??= n;
    else if (u === "w") out.power ??= n;
    else out.screen ??= n;
  }
  return out;
}

function conditionOf(t: string, attrValue: string | null): ItemCondition {
  const s = deaccentLower(attrValue ?? "");
  if (/^(new|novo)$/.test(s)) return "new";
  if (/^(used|usado)$/.test(s)) return "used";
  if (/refurb|recondicionado/.test(s)) return "refurbished";
  if (/\b(recondicionado|refurbished|remanufaturado)\b/.test(t)) return "refurbished";
  if (/\b(usado|seminovo|vitrine|open box|mostruario)\b/.test(t)) return "used";
  if (/\bnovo\b/.test(t)) return "new";
  return "unknown";
}

function voltageOf(t: string): ProductIdentity["voltage"] {
  if (/\bbivolt\b/.test(t)) return "bivolt";
  if (/\b(110|127)\s*v\b/.test(t)) return "127";
  if (/\b220\s*v\b/.test(t)) return "220";
  return null;
}

function sizeOf(t: string, attrValue: string | null): string | null {
  if (attrValue) return deaccentLower(attrValue).trim();
  const m = t.match(/\btam(?:anho)?\.?\s*([a-z0-9]{1,3})\b/) ?? t.match(/\bn[ºo°]\s*(\d{2})\b/);
  return m ? m[1] : null;
}

/** Tokens com letra E número (ex.: "a1954", "qn55q8", "rtx4060") que não são medidas/voltagem. */
function modelTokensOf(t: string): string[] {
  const joined = t.replace(/\b([a-z]{2,4})\s+(\d{3,5})\b/g, "$1$2"); // "rtx 4060" → "rtx4060"
  const tokens = joined.match(/\b[a-z0-9-]{3,}\b/g) ?? [];
  return [...new Set(tokens.filter((x) =>
    /\d/.test(x) && /[a-z]/.test(x) &&
    !/^\d+(?:gb|tb|ml|l|kg|g|mah|w|v|pol|x|un|pcs)$/.test(x),
  ))].sort();
}

export function extractIdentity(p: Product): ProductIdentity {
  const t = deaccentLower(`${p.title}`).replace(/[()[\],;]/g, " ");
  const colorAttr = attr(p, "color", "cor");
  const color = colorAttr ? deaccentLower(colorAttr) : COLORS.find((c) => new RegExp(`\\b${c}\\b`).test(t)) ?? null;
  const brand = p.brand?.name && !/^(generico|genérico|sem marca|outros?)$/i.test(p.brand.name) ? deaccentLower(p.brand.name).trim() : null;
  const unitAttr = attr(p, "unit_count", "units_per_pack", "quantidade");
  return {
    gtin: normalizeGtin(attr(p, "gtin", "ean", "upc")),
    catalogProductId: attr(p, "catalog_product_id"),
    brand,
    modelTokens: modelTokensOf(t),
    condition: conditionOf(t, attr(p, "condition", "condicao")),
    unitCount: unitAttr && /^\d+$/.test(unitAttr) ? Number(unitAttr) : unitCountOf(t),
    isKit: KIT.test(t),
    isAccessory: ACCESSORY.test(t),
    voltage: voltageOf(t),
    color,
    size: sizeOf(t, attr(p, "size", "tamanho")),
    measures: measuresOf(t),
  };
}

// ---------------------------------------------------------------- comparação

export function compareIdentity(a: ProductIdentity, b: ProductIdentity): IdentityComparison {
  const conflicts: IdentityConflict[] = [];
  const diff = (field: string, x: unknown, y: unknown) => {
    if (x != null && y != null && x !== y) conflicts.push({ field, a: String(x), b: String(y) });
  };
  diff("gtin", a.gtin, b.gtin);
  diff("brand", a.brand, b.brand);
  if (a.condition !== "unknown" && b.condition !== "unknown") diff("condition", a.condition, b.condition);
  // Quantidade: "kit" sem número declarado conta como diferente de unidade avulsa.
  const ua = a.unitCount ?? (a.isKit ? null : 1);
  const ub = b.unitCount ?? (b.isKit ? null : 1);
  if (ua != null && ub != null) diff("unitCount", ua, ub);
  if (a.isKit !== b.isKit && !(ua != null && ua === ub)) conflicts.push({ field: "kit", a: a.isKit ? "kit" : "unidade", b: b.isKit ? "kit" : "unidade" });
  if (a.isAccessory !== b.isAccessory) conflicts.push({ field: "accessory", a: a.isAccessory ? "acessório" : "produto", b: b.isAccessory ? "acessório" : "produto" });
  diff("voltage", a.voltage, b.voltage);
  diff("color", a.color, b.color);
  diff("size", a.size, b.size);
  for (const k of Object.keys(a.measures)) diff(k, a.measures[k], b.measures[k]);
  if (a.modelTokens.length && b.modelTokens.length && !a.modelTokens.some((x) => b.modelTokens.includes(x))) {
    conflicts.push({ field: "model", a: a.modelTokens.join(" "), b: b.modelTokens.join(" ") });
  }

  if (conflicts.length) return { verdict: "different", basis: null, conflicts };
  if (a.gtin && a.gtin === b.gtin) return { verdict: "same", basis: "gtin", conflicts };
  if (a.catalogProductId && a.catalogProductId === b.catalogProductId) return { verdict: "same", basis: "catalog_product", conflicts };
  return { verdict: "unconfirmed", basis: null, conflicts };
}

export function compareProducts(a: Product, b: Product): IdentityComparison {
  return compareIdentity(extractIdentity(a), extractIdentity(b));
}
