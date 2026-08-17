/**
 * Connectors · AliExpress (adapter preparado — Open Platform / Portals)
 * Requisicoes assinadas (signAliExpress). Ativa quando ALIEXPRESS_APP_KEY/SECRET
 * existirem E a conta de afiliado for aprovada. Status: NEEDS_APPROVAL.
 */
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import { ExternalConnector } from "./external-base";
import { signAliExpress } from "./signing";

export class AliExpressConnector extends ExternalConnector {
  readonly id = "aliexpress";
  readonly label = "AliExpress";

  isConfigured(): boolean {
    return Boolean(process.env.ALIEXPRESS_APP_KEY && process.env.ALIEXPRESS_APP_SECRET);
  }

  protected async fetchFromPartner(query: ProductQuery): Promise<Product[]> {
    // Preparacao: monta e assina os parametros do metodo de busca de afiliado.
    const params: Record<string, string> = {
      app_key: process.env.ALIEXPRESS_APP_KEY ?? "",
      method: "aliexpress.affiliate.product.query",
      timestamp: String(Date.now()),
      sign_method: "sha256",
      keywords: (query.keywords ?? []).join(" "),
    };
    params.sign = signAliExpress(params, process.env.ALIEXPRESS_APP_SECRET ?? "");

    // Integracao final (chamada ao endpoint /sync + normalizacao) entra aqui apos
    // aprovacao no Portals. Ate la, adapter preparado (sem retorno fragil).
    return [];
  }
}
