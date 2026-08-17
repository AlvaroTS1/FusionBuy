/**
 * Search Intent — Product Profile (Reconstrução do núcleo de busca)
 * Normaliza um candidato numa representação testável isoladamente
 * (product -> ProductProfile), reaproveitando os sinais JÁ calculados no
 * resto do motor (GLOBAL_ACCESSORY_TERMS, MEDIA_MARKERS/BOOK_RE) em vez de
 * duplicar taxonomia. Só o TÍTULO decide role — mesma disciplina de
 * identityText() já estabelecida (categoria de marketplace é ruído, nunca
 * autoridade; descrição de terceiro é ruidosa demais para decidir papel).
 */
import { deaccentLower } from "@/engines/query/normalize";
import { findWord, unorderedPhraseMatch } from "@/engines/query/text-match";
import { MEDIA_MARKERS, BOOK_RE } from "@/engines/search-quality";
import { GLOBAL_ACCESSORY_TERMS, ARTIFACT_ROLE_TERMS } from "@/engines/search-quality/product-intent-filter";
import type { Product } from "@/engines/product-index/types";
import type { ProductProfile, ProductRole } from "./types";

const TOY_MARKERS = ["miniature", "miniatura", "mini brands", "toy", "brinquedo", "collectible", "colecionavel"];
const PACKAGING_MARKERS = ["box", "boxes", "caixa", "empty box", "caixa vazia", "embalagem vazia", "unopened box"];

function normalizeTitle(title: string): string {
  return deaccentLower(title).replace(/\s+/g, " ").trim();
}

export function buildProductProfile(product: Product): ProductProfile {
  const title = normalizeTitle(product.title);

  const toyHit = TOY_MARKERS.find((t) => unorderedPhraseMatch(title, t));
  if (toyHit) {
    return { title: product.title, brand: product.brand?.name ?? null, category: product.category?.name ?? null, role: "toy", roleEvidence: toyHit };
  }

  const packagingHit = PACKAGING_MARKERS.find((t) => unorderedPhraseMatch(title, t));
  if (packagingHit) {
    return { title: product.title, brand: product.brand?.name ?? null, category: product.category?.name ?? null, role: "packaging", roleEvidence: packagingHit };
  }

  if (BOOK_RE.test(title)) {
    return { title: product.title, brand: product.brand?.name ?? null, category: product.category?.name ?? null, role: "media", roleEvidence: "book" };
  }
  const mediaHit = MEDIA_MARKERS.find((m) => findWord(title, [m]));
  if (mediaHit) {
    return { title: product.title, brand: product.brand?.name ?? null, category: product.category?.name ?? null, role: "media", roleEvidence: mediaHit };
  }

  const accessoryHit = GLOBAL_ACCESSORY_TERMS.find((t) => unorderedPhraseMatch(title, t));
  if (accessoryHit) {
    return { title: product.title, brand: product.brand?.name ?? null, category: product.category?.name ?? null, role: "accessory", roleEvidence: accessoryHit };
  }

  // Sem evidência de papel secundário — não é o mesmo que "provado produto
  // principal": fica `unknown`, e é a camada de elegibilidade (que também
  // sabe o TIPO pedido) quem decide se isso basta.
  const role: ProductRole = "unknown";
  return { title: product.title, brand: product.brand?.name ?? null, category: product.category?.name ?? null, role, roleEvidence: null };
}
