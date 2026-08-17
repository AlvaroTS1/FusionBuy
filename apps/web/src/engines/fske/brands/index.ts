/**
 * FSKE · Brands
 * Detecção de marca por frase inteira (marcas de nome composto, tipo
 * "western digital", ganham de qualquer substring parcial) + o que cada
 * marca legitimamente produz (usado pelo semantic-matcher).
 */
import { allBrands, getBrand } from "../knowledge";
import { normalizeText, phrasePresent } from "../taxonomy";
import type { BrandId, CategoryId } from "../types";

const brandIdsByLength = allBrands()
  .map((b) => b.id)
  .sort((a, b) => b.length - a.length);

export function detectBrand(text: string): BrandId | null {
  const normalized = normalizeText(text);
  for (const id of brandIdsByLength) {
    if (phrasePresent(normalized, id)) return id;
  }
  return null;
}

export function brandMakes(brandId: BrandId): CategoryId[] {
  return getBrand(brandId)?.categories ?? [];
}

export function brandLabel(brandId: BrandId): string | null {
  return getBrand(brandId)?.label ?? null;
}
