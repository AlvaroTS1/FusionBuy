/**
 * Intelligent Query Engine · Extração de entidades (determinística)
 * Trabalha sobre os tokens NORMALIZADOS (sem acento, minúsculos) + o texto normalizado.
 */
import { normalize } from "./normalize";
import { applyPhraseSynonyms } from "./tokenizer";
import { BRAND_ALIASES, BRANDS, COLORS, CONDITIONS, FEATURES, GENDERS, SPORTS, USES } from "./lexicon";

export interface Entities {
  brand: string | null;
  model: string | null;
  color: string | null;
  gender: string | null;
  sport: string | null;
  use: string | null;
  features: string[];
  restrictions: string[];
}

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Extrai entidades a partir do texto cru. */
export function extractEntities(text: string): Entities {
  const norm = applyPhraseSynonyms(normalize(text));
  const words = norm.split(" ").filter(Boolean);
  const wordSet = new Set(words);

  const brandFound = words.find((w) => BRANDS.has(w)) ?? null;
  // Canonicaliza aliases (iphone->apple, galaxy->samsung) para casar com os
  // produtos reais do marketplace, que trazem a marca ("Apple iPhone 16").
  const brandRaw = brandFound ? BRAND_ALIASES[brandFound] ?? brandFound : null;
  const color = words.find((w) => COLORS.has(w)) ?? null;
  const gender = words.map((w) => GENDERS[w]).find(Boolean) ?? null;
  const sport = words.find((w) => SPORTS.has(w)) ?? null;
  const use = words.map((w) => USES[w]).find(Boolean) ?? null;

  const features = words.filter((w) => FEATURES.has(w));
  const restrictions: string[] = [];
  for (const w of words) if (CONDITIONS[w]) restrictions.push(CONDITIONS[w]);
  // "sem fio" / "com fio" e similares
  const semMatch = norm.match(/\bsem (\w+)/);
  if (semMatch) restrictions.push(`sem ${semMatch[1]}`);

  // Modelo: token alfanumérico (mistura letra+dígito) próximo, ex.: "g84", "pegasus40".
  const model = words.find((w) => /[a-z]/.test(w) && /\d/.test(w) && w.length >= 2 && !FEATURES.has(w)) ?? null;

  return {
    brand: brandRaw ? titleCase(brandRaw) : null,
    model: model ?? null,
    color: color ?? null,
    gender: gender ?? null,
    sport: sport ?? null,
    use: use ?? null,
    features: Array.from(new Set(features)),
    restrictions: Array.from(new Set(restrictions)),
  };
}

export { titleCase };
