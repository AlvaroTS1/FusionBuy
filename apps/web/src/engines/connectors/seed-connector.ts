/**
 * Connectors · Seed Connector (ATIVO no MVP)
 * Serve o catalogo canonico a partir do Product Index. E o unico conector
 * "ligado" por padrao — garante uma demo funcional sem depender de terceiros.
 */
import type { ProductQuery, ProductRepository } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import type { MarketplaceConnector } from "./connector";
import { runConnector } from "./logging";

export class SeedConnector implements MarketplaceConnector {
  readonly id = "seed";
  readonly label = "Catálogo Fusion (demo)";

  constructor(private readonly repo: ProductRepository) {}

  isConfigured(): boolean {
    return true;
  }

  async search(query: ProductQuery): Promise<Product[]> {
    const { products } = await runConnector(this.id, () => this.repo.query(query));
    return products;
  }
}
