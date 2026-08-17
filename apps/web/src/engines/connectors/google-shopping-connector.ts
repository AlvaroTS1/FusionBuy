/**
 * Connectors · Google Shopping (SEM integracao oficial adequada)
 * A Content API for Shopping serve para o merchant gerenciar os PROPRIOS produtos,
 * nao para buscar o catalogo publico. Nao ha meio oficial para o nosso caso de uso;
 * alternativas de terceiros seriam raspagem (proibido). Status: NOT_AVAILABLE.
 */
import { ExternalConnector } from "./external-base";

export class GoogleShoppingConnector extends ExternalConnector {
  readonly id = "google-shopping";
  readonly label = "Google Shopping";

  isConfigured(): boolean {
    return false; // sem integracao oficial de busca de catalogo publico
  }
}
