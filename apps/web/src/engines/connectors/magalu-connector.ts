/**
 * Connectors · Magazine Luiza (adapter preparado — feed de afiliados)
 * Sem API publica de busca de catalogo; integracao via feed/rede de afiliados
 * autorizada. Ativa com MAGALU_AFFILIATE_TOKEN. Status: WAITING_CREDENTIALS.
 */
import { ExternalConnector } from "./external-base";

export class MagaluConnector extends ExternalConnector {
  readonly id = "magalu";
  readonly label = "Magazine Luiza";

  isConfigured(): boolean {
    return Boolean(process.env.MAGALU_AFFILIATE_TOKEN);
  }

  // fetchFromPartner: consumo do feed de afiliados autorizado entra aqui.
}
