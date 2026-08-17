/**
 * Connectors · Netshoes (adapter preparado — feed de afiliados)
 * Sem API publica; integracao via rede de afiliados (ex.: Awin/Lomadee) com feed
 * autorizado. Ativa com NETSHOES_AFFILIATE_TOKEN. Status: WAITING_CREDENTIALS.
 */
import { ExternalConnector } from "./external-base";

export class NetshoesConnector extends ExternalConnector {
  readonly id = "netshoes";
  readonly label = "Netshoes";

  isConfigured(): boolean {
    return Boolean(process.env.NETSHOES_AFFILIATE_TOKEN);
  }

  // fetchFromPartner: consumo do feed de afiliados autorizado entra aqui.
}
