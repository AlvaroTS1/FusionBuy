import { matchAmazonSearch } from "./matcher";
import type { AmazonSearchMatch } from "./types";

/**
 * Amazon Search Provider — NÃO é um MarketplaceConnector: não retorna Product
 * nem participa do Search/Ranking/Decision Engine. É uma ação comercial
 * paralela, resolvida na própria rota de busca. Quando a Amazon Creators API
 * for liberada, um AmazonCatalogProvider (produtos completos) nasce ao lado
 * deste, sem substituí-lo.
 */
export class AmazonSearchProvider {
  match(text: string): AmazonSearchMatch | null {
    return matchAmazonSearch(text);
  }
}

export const amazonSearchProvider = new AmazonSearchProvider();
