/**
 * Connectors · Amazon (adapter preparado — Product Advertising API 5.0)
 * Ativa com credenciais Associates + assinatura AWS4. Status: NEEDS_APPROVAL
 * (conta Associates exige 3 vendas qualificadas para manter acesso a PA-API).
 */
import { ExternalConnector } from "./external-base";

export class AmazonConnector extends ExternalConnector {
  readonly id = "amazon";
  readonly label = "Amazon";

  isConfigured(): boolean {
    return Boolean(
      process.env.AMAZON_ACCESS_KEY && process.env.AMAZON_SECRET_KEY && process.env.AMAZON_PARTNER_TAG,
    );
  }

  // fetchFromPartner: PA-API 5.0 (SearchItems) com assinatura AWS4 entra aqui
  // apos aprovacao. Adapter preparado (herda retorno seguro []).
}
