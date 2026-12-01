import type { AmazonSearchEntry } from "./types";
import { buildAmazonSearchUrl } from "./link";

/**
 * Atalhos de busca da Amazon (Associados, tag fusionbuybr-20 — ver link.ts).
 * Antes eram links curtos link.amazon gerados na conta atsautomacoes-20 (outro
 * negócio); agora cada URL é montada com a tag da Fusion Buy. São buscas
 * (/s?k=), nunca produtos: sem preço, imagem ou estoque.
 */
const KEYWORDS = [
  "iphone 17 pro max",
  "motorola edge 70",
  "motorola edge 70 fusion",
  "samsung s26",
  "tv 55 polegadas",
  "tv 50 polegadas",
  "cadeira gamer",
  "philips",
  "brastemp",
  "new balance",
  "fila",
  "vans",
  "ray ban",
  "óculos",
  "brinquedos",
  "casa",
  "ferramentas",
  "shopping",
  "carro",
  "cabelo"
];

export const AMAZON_SEARCH_CATALOG: AmazonSearchEntry[] = KEYWORDS.map((keyword) => ({
  keyword,
  affiliateUrl: buildAmazonSearchUrl(keyword),
  enabled: true,
}));
