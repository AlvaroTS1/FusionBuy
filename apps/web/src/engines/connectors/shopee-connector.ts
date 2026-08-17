/**
 * Connectors · Shopee (adapter preparado — Open Platform / Affiliate)
 * Requisicoes assinadas (signShopee). Ativa com SHOPEE_PARTNER_ID/KEY apos
 * aprovacao no Open Platform. Status: NEEDS_APPROVAL.
 */
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import { ExternalConnector } from "./external-base";
import { signShopee } from "./signing";

export class ShopeeConnector extends ExternalConnector {
  readonly id = "shopee";
  readonly label = "Shopee";

  isConfigured(): boolean {
    return Boolean(process.env.SHOPEE_PARTNER_ID && process.env.SHOPEE_PARTNER_KEY);
  }

  protected async fetchFromPartner(query: ProductQuery): Promise<Product[]> {
    // Preparacao: assina a requisicao conforme o Open Platform.
    const apiPath = "/api/v2/product/search_item";
    const timestamp = Math.floor(Date.now() / 1000);
    void signShopee({
      partnerId: process.env.SHOPEE_PARTNER_ID ?? "",
      apiPath,
      timestamp,
      partnerKey: process.env.SHOPEE_PARTNER_KEY ?? "",
    });
    void query;
    // Chamada + normalizacao entram aqui apos aprovacao. Adapter preparado.
    return [];
  }
}
