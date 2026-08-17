import type { Product } from "@/engines/product-index/types";

/** Texto real do anúncio (título+descrição) — nunca inventa spec que não está aí. */
export function textOf(product: Product): string {
  return `${product.title} ${product.description}`.toLowerCase();
}

export function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

export function countMatches(text: string, patterns: RegExp[]): number {
  return patterns.filter((re) => re.test(text)).length;
}
