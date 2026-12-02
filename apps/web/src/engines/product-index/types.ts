/**
 * Product Index · Modelo canonico (Fase 4)
 * Produtos, Ofertas, Categorias, Marcas, Imagens.
 * Um Produto e o item de catalogo; as Ofertas sao por loja (preco/entrega/estoque).
 */
import type { PriceQuote } from "@/engines/price-integrity/types";

export interface Brand {
  id: string;
  name: string;
  slug: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
}

export interface Offer {
  id: string;
  store: string; // "Mercado Livre", "Amazon", "Seed", ...
  connector: string; // id do conector de origem
  priceBRL: number;
  url: string; // link para comprar (pode virar link de afiliado no futuro)
  inStock: boolean;
  freeShipping: boolean;
  installments?: string | null; // ex.: "12x de R$41,58"
  /**
   * Procedência do preço (fonte, horário, condições). Opcional: conectores
   * que não sabem informar deixam ausente — nunca inventamos horário nem
   * condição. Ver engines/price-integrity.
   */
  priceQuote?: PriceQuote;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  brand: Brand;
  category: Category;
  imageUrl: string;
  attributes: Record<string, string | number | boolean>; // specs: cor, tamanho, etc.
  rating: number; // 0..5
  ratingCount: number;
  popularity: number; // 0..100 (proxy de demanda)
  offers: Offer[];
}

/** Preco minimo entre as ofertas em estoque (ou a menor oferta, se nenhuma em estoque). */
export function bestPrice(product: Product): number {
  const inStock = product.offers.filter((o) => o.inStock);
  const pool = inStock.length > 0 ? inStock : product.offers;
  if (pool.length === 0) return Number.POSITIVE_INFINITY;
  return Math.min(...pool.map((o) => o.priceBRL));
}

/** Melhor oferta (menor preco em estoque). */
export function bestOffer(product: Product): Offer | undefined {
  const inStock = product.offers.filter((o) => o.inStock);
  const pool = inStock.length > 0 ? inStock : product.offers;
  return [...pool].sort((a, b) => a.priceBRL - b.priceBRL)[0];
}

/** URL de compra falsa/placeholder — nunca deve virar botão "Comprar" (Sprint Omega Obj 11). */
export function isPlaceholderUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  return /example\.com|placeholder|localhost|^#|^\/\s*$/i.test(url);
}

/**
 * Produto de DEMONSTRAÇÃO (catálogo seed): todas as ofertas apontam para
 * placeholder. Usado para nunca deixar o seed competir com produto real
 * (Obj 7) e para não exibir botão de compra falso (Obj 11).
 */
export function isDemoProduct(product: Product): boolean {
  return product.offers.length === 0 || product.offers.every((o) => isPlaceholderUrl(o.url));
}
