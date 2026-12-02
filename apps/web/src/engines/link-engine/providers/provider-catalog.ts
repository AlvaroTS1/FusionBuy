/**
 * Fusion Commerce Link Engine™ · Catálogo de Provedores (Sprint 13)
 * Especificação declarativa de todos os provedores preparados. Nenhum valor de
 * credencial vive aqui — apenas NOMES de variáveis de ambiente. Cada provedor
 * fica inerte (nunca resolve como afiliado) até que suas envs existam.
 *
 * Duas estratégias de montagem de URL, ambas puramente locais (nenhuma chamada
 * de rede, nenhuma API real chamada nesta sprint):
 *  - "query-param": anexa um parâmetro de rastreio na PRÓPRIA url do produto
 *    (usado por marketplaces e plataformas de produto digital — donos da url).
 *  - "redirect-wrap": embrulha a url original como parâmetro dentro do domínio
 *    de redirecionamento do provedor (usado por redes de afiliados).
 * Os templates abaixo são ILUSTRATIVOS/ESTRUTURAIS — refletem o formato público
 * conhecido de cada rede, mas devem ser validados contra a documentação oficial
 * no momento de uma integração real (nenhuma chamada de API é feita agora).
 */

export type ProviderKind = "marketplace" | "affiliate-network" | "digital-products";

export type DomainMatch = { mode: "fixed"; domains: string[] } | { mode: "env"; envVar: string };

export interface LinkProviderSpec {
  id: string;
  label: string;
  kind: ProviderKind;
  strategy: "query-param" | "redirect-wrap";
  needsApproval: boolean;
  domainMatch: DomainMatch;
  /** Nomes das variáveis de ambiente exigidas para operar (nunca valores). */
  credentials: string[];
  build: {
    redirectBase?: string; // apenas redirect-wrap
    queryParam?: string; // apenas query-param
    idEnv: string;
    secondaryEnv?: string;
    /** query-param: parâmetros adicionais (ex.: matt_tool do Mercado Livre). */
    extraParams?: Array<{ param: string; env: string }>;
  };
  /**
   * Só gera link de afiliado quando esta variável vale exatamente "true":
   * marca que a atribuição de comissão foi COMPROVADA (venda de teste no
   * painel do programa). Sem ela, o link sai sem parâmetros e affiliate=false.
   */
  verifiedEnv?: string;
  docs?: string;
  notes?: string;
}

export const LINK_PROVIDER_CATALOG: LinkProviderSpec[] = [
  // ---------------- Marketplaces (query-param na própria URL) ----------------
  {
    id: "mercadolivre", label: "Mercado Livre", kind: "marketplace", strategy: "query-param", needsApproval: true,
    domainMatch: { mode: "fixed", domains: ["mercadolivre.", "mercadolibre."] },
    credentials: ["MELI_LINK_AFFILIATE_TAG", "MELI_LINK_AFFILIATE_TOOL"],
    build: { queryParam: "matt_word", idEnv: "MELI_LINK_AFFILIATE_TAG", extraParams: [{ param: "matt_tool", env: "MELI_LINK_AFFILIATE_TOOL" }] },
    verifiedEnv: "MELI_AFFILIATE_VERIFIED",
    docs: "https://www.mercadolivre.com.br/l/afiliados-home",
    notes: "Programa de Afiliados e Criadores do ML. NÃO há API oficial de link de afiliado: o formato (matt_word + matt_tool) vem de links gerados no painel. Fica inerte até MELI_AFFILIATE_VERIFIED=true, que só deve ser criada depois de uma venda de teste aparecer no painel (docs/INTEGRACAO_AFILIADOS_MERCADO_LIVRE.md).",
  },
  {
    id: "amazon", label: "Amazon", kind: "marketplace", strategy: "query-param", needsApproval: true,
    domainMatch: { mode: "fixed", domains: ["amazon."] },
    credentials: ["AMAZON_ASSOCIATE_TAG"],
    build: { queryParam: "tag", idEnv: "AMAZON_ASSOCIATE_TAG" },
    docs: "https://affiliate-program.amazon.com",
    notes: "Amazon Associates — tag anexada à URL do produto.",
  },
  {
    id: "shopee", label: "Shopee", kind: "marketplace", strategy: "query-param", needsApproval: true,
    domainMatch: { mode: "fixed", domains: ["shopee."] },
    credentials: ["SHOPEE_LINK_AFFILIATE_ID"],
    build: { queryParam: "af_id", idEnv: "SHOPEE_LINK_AFFILIATE_ID" },
    docs: "https://affiliate.shopee.com.br",
    notes: "Integração real geraria short-link via API do programa de afiliados.",
  },
  {
    id: "aliexpress", label: "AliExpress", kind: "marketplace", strategy: "query-param", needsApproval: true,
    domainMatch: { mode: "fixed", domains: ["aliexpress."] },
    credentials: ["ALIEXPRESS_LINK_TRACKING_ID"],
    build: { queryParam: "aff_trace_key", idEnv: "ALIEXPRESS_LINK_TRACKING_ID" },
    docs: "https://portals.aliexpress.com",
    notes: "Integração real geraria link via AliExpress Affiliate Portals.",
  },
  {
    id: "ebay", label: "eBay", kind: "marketplace", strategy: "redirect-wrap", needsApproval: false,
    domainMatch: { mode: "fixed", domains: ["ebay."] },
    credentials: ["EBAY_EPN_CAMPAIGN_ID"],
    build: { redirectBase: "https://rover.ebay.com/rover/1", idEnv: "EBAY_EPN_CAMPAIGN_ID" },
    docs: "https://partnernetwork.ebay.com",
    notes: "eBay Partner Network — formato Rover ilustrativo.",
  },

  // ---------------- Produtos digitais (query-param) ----------------
  {
    id: "hotmart", label: "Hotmart", kind: "digital-products", strategy: "query-param", needsApproval: false,
    domainMatch: { mode: "fixed", domains: ["hotmart."] },
    credentials: ["HOTMART_AFFILIATE_CODE"],
    build: { queryParam: "ap", idEnv: "HOTMART_AFFILIATE_CODE" },
    docs: "https://developers.hotmart.com",
  },
  {
    id: "eduzz", label: "Eduzz", kind: "digital-products", strategy: "query-param", needsApproval: false,
    domainMatch: { mode: "fixed", domains: ["eduzz."] },
    credentials: ["EDUZZ_AFFILIATE_CODE"],
    build: { queryParam: "a", idEnv: "EDUZZ_AFFILIATE_CODE" },
    docs: "https://developers.eduzz.com",
  },
  {
    id: "monetizze", label: "Monetizze", kind: "digital-products", strategy: "query-param", needsApproval: false,
    domainMatch: { mode: "fixed", domains: ["monetizze."] },
    credentials: ["MONETIZZE_AFFILIATE_CODE"],
    build: { queryParam: "a", idEnv: "MONETIZZE_AFFILIATE_CODE" },
    docs: "https://api.monetizze.com.br",
  },
  {
    id: "clickbank", label: "ClickBank", kind: "digital-products", strategy: "query-param", needsApproval: false,
    domainMatch: { mode: "fixed", domains: ["clickbank."] },
    credentials: ["CLICKBANK_AFFILIATE_ID"],
    build: { queryParam: "affiliate", idEnv: "CLICKBANK_AFFILIATE_ID" },
    docs: "https://developer.clickbank.com",
  },
  {
    id: "digistore24", label: "Digistore24", kind: "digital-products", strategy: "query-param", needsApproval: false,
    domainMatch: { mode: "fixed", domains: ["digistore24."] },
    credentials: ["DIGISTORE24_AFFILIATE_ID"],
    build: { queryParam: "aff", idEnv: "DIGISTORE24_AFFILIATE_ID" },
    docs: "https://docs.digistore24.com",
  },

  // ---------------- Redes de afiliados (redirect-wrap; domínios configuráveis) ----------------
  {
    id: "awin", label: "Awin", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "AWIN_MERCHANT_DOMAINS" },
    credentials: ["AWIN_AFFILIATE_ID", "AWIN_MERCHANT_ID"],
    build: { redirectBase: "https://www.awin1.com/cread.php", idEnv: "AWIN_AFFILIATE_ID", secondaryEnv: "AWIN_MERCHANT_ID" },
    docs: "https://wiki.awin.com",
  },
  {
    id: "cj", label: "CJ Affiliate", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "CJ_MERCHANT_DOMAINS" },
    credentials: ["CJ_PID", "CJ_WEBSITE_ID"],
    build: { redirectBase: "https://www.jdoqocy.com/click", idEnv: "CJ_PID", secondaryEnv: "CJ_WEBSITE_ID" },
    docs: "https://developers.cj.com",
  },
  {
    id: "impact", label: "Impact.com", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "IMPACT_MERCHANT_DOMAINS" },
    credentials: ["IMPACT_CAMPAIGN_ID", "IMPACT_PROGRAM_ID"],
    build: { redirectBase: "https://partner.impact.com/c", idEnv: "IMPACT_CAMPAIGN_ID", secondaryEnv: "IMPACT_PROGRAM_ID" },
    docs: "https://developer.impact.com",
  },
  {
    id: "rakuten-advertising", label: "Rakuten Advertising", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "RAKUTEN_ADV_MERCHANT_DOMAINS" },
    credentials: ["RAKUTEN_ADV_AFFILIATE_ID", "RAKUTEN_ADV_MERCHANT_ID"],
    build: { redirectBase: "https://click.linksynergy.com/deeplink", idEnv: "RAKUTEN_ADV_AFFILIATE_ID", secondaryEnv: "RAKUTEN_ADV_MERCHANT_ID" },
    docs: "https://rakutenadvertising.com",
  },
  {
    id: "shareasale", label: "ShareASale", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "SHAREASALE_MERCHANT_DOMAINS" },
    credentials: ["SHAREASALE_AFFILIATE_ID", "SHAREASALE_MERCHANT_ID"],
    build: { redirectBase: "https://www.shareasale.com/r.cfm", idEnv: "SHAREASALE_AFFILIATE_ID", secondaryEnv: "SHAREASALE_MERCHANT_ID" },
    docs: "https://www.shareasale.com",
  },
  {
    id: "tradedoubler", label: "TradeDoubler", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "TRADEDOUBLER_MERCHANT_DOMAINS" },
    credentials: ["TRADEDOUBLER_AFFILIATE_ID", "TRADEDOUBLER_PROGRAM_ID"],
    build: { redirectBase: "https://clk.tradedoubler.com/click", idEnv: "TRADEDOUBLER_AFFILIATE_ID", secondaryEnv: "TRADEDOUBLER_PROGRAM_ID" },
    docs: "https://dev.tradedoubler.com",
  },
  {
    id: "webgains", label: "Webgains", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "WEBGAINS_MERCHANT_DOMAINS" },
    credentials: ["WEBGAINS_AFFILIATE_ID", "WEBGAINS_PROGRAM_ID"],
    build: { redirectBase: "https://track.webgains.com/click.html", idEnv: "WEBGAINS_AFFILIATE_ID", secondaryEnv: "WEBGAINS_PROGRAM_ID" },
    docs: "https://www.webgains.com",
  },
  {
    id: "partnerize", label: "Partnerize", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "PARTNERIZE_MERCHANT_DOMAINS" },
    credentials: ["PARTNERIZE_PUBLISHER_ID", "PARTNERIZE_CAMPAIGN_ID"],
    build: { redirectBase: "https://prf.hn/click", idEnv: "PARTNERIZE_PUBLISHER_ID", secondaryEnv: "PARTNERIZE_CAMPAIGN_ID" },
    docs: "https://developer.partnerize.com",
  },
  {
    id: "flexoffers", label: "FlexOffers", kind: "affiliate-network", strategy: "redirect-wrap", needsApproval: true,
    domainMatch: { mode: "env", envVar: "FLEXOFFERS_MERCHANT_DOMAINS" },
    credentials: ["FLEXOFFERS_AFFILIATE_ID", "FLEXOFFERS_MERCHANT_ID"],
    build: { redirectBase: "https://track.flexlinkspro.com/g.ashx", idEnv: "FLEXOFFERS_AFFILIATE_ID", secondaryEnv: "FLEXOFFERS_MERCHANT_ID" },
    docs: "https://www.flexoffers.com",
  },
];

export function specById(id: string): LinkProviderSpec | undefined {
  return LINK_PROVIDER_CATALOG.find((p) => p.id === id);
}
