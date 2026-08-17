/**
 * Product Index · Repositorio (porta)
 * Interface unica de acesso ao catalogo. Search e Ranking dependem desta porta,
 * nunca de uma implementacao concreta (Prisma ou memoria).
 */
import type { Product } from "./types";

export interface ProductQuery {
  keywords?: string[];
  category?: string | null;
  brand?: string | null;
  priceMax?: number | null;
  priceMin?: number | null;
  /**
   * FSKE (Fusion Shopping Knowledge Engine) — termos adicionais da categoria
   * semântica resolvida (ex.: categoria "climatization" -> ["ar
   * condicionado","split","windfree",...]), pra refinar o prefiltro SQL de
   * conectores que optarem por usá-lo (hoje só o Feed Store). Opcional:
   * conectores que não conhecem o campo simplesmente ignoram.
   */
  fskeBoostTerms?: string[];
}

export interface ProductRepository {
  /** Retorna candidatos que casam com a query (filtragem grosseira; ranking vem depois). */
  query(q: ProductQuery): Promise<Product[]>;
  /** Busca por ids (para comparacao e favoritos). */
  byIds(ids: string[]): Promise<Product[]>;
  /** Total de itens no indice (health/diagnostico). */
  count(): Promise<number>;
}
