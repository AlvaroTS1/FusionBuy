/**
 * Connectors · Catalogo de provedores (relatorio de integracao)
 * Fonte de verdade sobre o que existe oficialmente para cada provedor e o status
 * atual da integracao. Usado para diagnostico e para o relatorio do Sprint 3.
 *
 * READY               = integracao implementada e operando agora.
 * WAITING_CREDENTIALS = codigo pronto; ativa sozinho quando as credenciais forem configuradas.
 * NEEDS_APPROVAL      = exige aprovacao do programa antes de obter credenciais.
 * NOT_AVAILABLE       = nao existe integracao oficial adequada ao nosso caso de uso.
 */

export type IntegrationStatus = "READY" | "WAITING_CREDENTIALS" | "NEEDS_APPROVAL" | "NOT_AVAILABLE";

export interface ProviderReport {
  id: string;
  label: string;
  officialApi: boolean;
  developerProgram: boolean;
  affiliateProgram: boolean;
  productFeed: boolean;
  credentials: string[];
  howToIntegrate: string;
  limitations: string;
  status: IntegrationStatus;
  docs?: string;
}

export const PROVIDER_CATALOG: ProviderReport[] = [
  {
    id: "mercadolivre",
    label: "Mercado Livre",
    officialApi: true,
    developerProgram: true,
    affiliateProgram: true,
    productFeed: true,
    credentials: ["MELI_CLIENT_ID", "MELI_CLIENT_SECRET"],
    howToIntegrate:
      "Criar app em developers.mercadolivre.com.br, obter client_id/secret, gerar access_token via OAuth (client_credentials) e consultar /sites/MLB/search. Implementado em mercadolivre-connector.ts.",
    limitations:
      "A busca publica passou a exigir access_token (retorna 403 sem auth). Rate limits por app. Token expira e precisa refresh.",
    status: "WAITING_CREDENTIALS",
    docs: "https://developers.mercadolivre.com.br",
  },
  {
    id: "amazon",
    label: "Amazon",
    officialApi: true,
    developerProgram: true,
    affiliateProgram: true,
    productFeed: false,
    credentials: ["AMAZON_ACCESS_KEY", "AMAZON_SECRET_KEY", "AMAZON_PARTNER_TAG"],
    howToIntegrate:
      "Product Advertising API 5.0 (PA-API). Requer conta Amazon Associates ativa + assinatura AWS4 das requisicoes. Adapter e assinatura preparados em amazon-connector.ts.",
    limitations:
      "Exige aprovacao: a conta Associates precisa de 3 vendas qualificadas em 180 dias para manter o acesso a PA-API. Assinatura AWS4 obrigatoria. Quotas rigidas.",
    status: "NEEDS_APPROVAL",
    docs: "https://webservices.amazon.com/paapi5/documentation/",
  },
  {
    id: "magalu",
    label: "Magazine Luiza",
    officialApi: false,
    developerProgram: true,
    affiliateProgram: true,
    productFeed: true,
    credentials: ["MAGALU_AFFILIATE_TOKEN (via rede de afiliados)"],
    howToIntegrate:
      "Nao ha API publica de busca de catalogo. Integracao via feed/rede de afiliados (ex.: Awin) ou Parceiro Magalu (voltado a sellers). Adapter preparado para consumir feed autorizado.",
    limitations:
      "API de marketplace e para vendedores gerenciarem os proprios produtos, nao para busca de catalogo. Busca depende de feed de afiliados aprovado.",
    status: "WAITING_CREDENTIALS",
    docs: "https://developers.magalu.com",
  },
  {
    id: "netshoes",
    label: "Netshoes",
    officialApi: false,
    developerProgram: false,
    affiliateProgram: true,
    productFeed: true,
    credentials: ["NETSHOES_AFFILIATE_TOKEN (via rede de afiliados)"],
    howToIntegrate:
      "Sem API publica. Integracao via rede de afiliados (ex.: Awin/Lomadee) com feed de produtos autorizado. Adapter preparado para consumir o feed.",
    limitations: "Depende de aprovacao em rede de afiliados. Sem endpoint oficial de busca em tempo real.",
    status: "WAITING_CREDENTIALS",
    docs: "https://www.netshoes.com.br",
  },
  {
    id: "shopee",
    label: "Shopee",
    officialApi: true,
    developerProgram: true,
    affiliateProgram: true,
    productFeed: true,
    credentials: ["SHOPEE_PARTNER_ID", "SHOPEE_PARTNER_KEY"],
    howToIntegrate:
      "Shopee Open Platform / Affiliate API com requisicoes assinadas (HMAC-SHA256 sobre partner_id+path+timestamp). Assinatura preparada em shopee-connector.ts.",
    limitations: "Exige aprovacao no Open Platform/Programa de Afiliados. Assinatura obrigatoria e janela de timestamp curta.",
    status: "NEEDS_APPROVAL",
    docs: "https://open.shopee.com/documents",
  },
  {
    id: "aliexpress",
    label: "AliExpress",
    officialApi: true,
    developerProgram: true,
    affiliateProgram: true,
    productFeed: true,
    credentials: ["ALIEXPRESS_APP_KEY", "ALIEXPRESS_APP_SECRET"],
    howToIntegrate:
      "AliExpress Open Platform / Portals (afiliados). API assinada (MD5/HMAC) via endpoint /sync, metodo aliexpress.affiliate.product.query. Assinatura preparada em aliexpress-connector.ts.",
    limitations: "Exige aprovacao no Portals. Assinatura obrigatoria. Comissao/links dependem de conta de afiliado ativa.",
    status: "NEEDS_APPROVAL",
    docs: "https://portals.aliexpress.com",
  },
  {
    id: "google-shopping",
    label: "Google Shopping",
    officialApi: false,
    developerProgram: true,
    affiliateProgram: false,
    productFeed: false,
    credentials: [],
    howToIntegrate:
      "A Content API for Shopping serve para o MERCHANT gerenciar os proprios produtos — nao ha API oficial para buscar o catalogo publico do Shopping. Sem meio autorizado para o nosso caso de uso.",
    limitations: "Nao existe endpoint oficial de busca de catalogo publico. Solucoes de terceiros seriam raspagem — proibido.",
    status: "NOT_AVAILABLE",
    docs: "https://developers.google.com/shopping-content",
  },
  {
    id: "openfoodfacts",
    label: "Open Food Facts",
    officialApi: true,
    developerProgram: true,
    affiliateProgram: false,
    productFeed: true,
    credentials: [],
    howToIntegrate:
      "API aberta e oficial (sem credenciais). Endpoint de busca cgi/search.pl. Implementado em openfoodfacts-connector.ts como PROVA de pipeline real ao vivo.",
    limitations:
      "Catalogo de alimentos/bens de consumo (nao marketplace). Sem precos/ofertas de loja. Desligado por padrao (FEATURE_OPENFOODFACTS=on para habilitar).",
    status: "READY",
    docs: "https://world.openfoodfacts.org/data",
  },
];

export function reportFor(id: string): ProviderReport | undefined {
  return PROVIDER_CATALOG.find((p) => p.id === id);
}
