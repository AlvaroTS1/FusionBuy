/**
 * Connectors · Platform Catalog (Sprint 7)
 * Pesquisa de integração de cada plataforma (documentação oficial) como DADO.
 * Estados honestos: READY | WAITING_CREDENTIALS | WAITING_APPROVAL | NOT_SUPPORTED | DEPRECATED.
 * Nenhum dado de produto é inventado aqui — apenas o mapa de como integrar.
 */
import type { Capabilities, PlatformSpec } from "./universal-connector";

const FULL: Capabilities = { search: true, getProduct: true, images: true, price: true, stock: true, reviews: true, commission: false, affiliateLink: false };
const AFF: Capabilities = { search: true, getProduct: true, images: true, price: true, stock: false, reviews: false, commission: true, affiliateLink: true };
const OPEN: Capabilities = { search: true, getProduct: true, images: true, price: false, stock: false, reviews: false, commission: false, affiliateLink: false };

type Req = Pick<PlatformSpec, "id" | "label" | "country" | "source" | "auth" | "official" | "baseState" | "docs">;

function mk(r: Req & Partial<PlatformSpec>): PlatformSpec {
  const affiliate = r.source === "AFFILIATE_NETWORK" || r.source === "BRAND_STORE" || r.affiliate === true;
  return {
    restStyle: "REST",
    affiliate,
    feed: r.source === "PRODUCT_FEED" || r.source === "AFFILIATE_NETWORK",
    sdk: false,
    needsApproval: r.baseState === "WAITING_APPROVAL",
    approvalTimeDays: r.baseState === "WAITING_APPROVAL" ? "3-15" : null,
    sandbox: false,
    rateLimit: null,
    credentials: [],
    capabilities: r.source === "AFFILIATE_NETWORK" || r.source === "BRAND_STORE" ? AFF : FULL,
    howToSearch: "Ver documentação oficial (endpoint de busca por palavra-chave).",
    howToImages: "Campo de imagem/URL no payload do produto.",
    howToPrice: "Campo de preço no payload do produto.",
    howToStock: "Campo de disponibilidade/estoque quando exposto.",
    howToReviews: "Rating/reviews quando expostos pela API.",
    howToCommission: r.source === "AFFILIATE_NETWORK" || r.source === "BRAND_STORE" ? "Taxa de comissão no feed/registro do programa." : "N/A (marketplace direto).",
    howToAffiliateLink: affiliate ? "Deep link gerado com o publisher/affiliate id." : "N/A.",
    howToBuyUrl: "permalink/URL do produto no payload.",
    ...r,
  };
}

export const PLATFORM_CATALOG: PlatformSpec[] = [
  // ---------------- BRASIL · Marketplaces ----------------
  mk({
    id: "mercadolivre", label: "Mercado Livre", country: "BR", source: "MARKETPLACE_API", auth: "OAUTH2_REFRESH",
    official: true, sandbox: true, baseState: "WAITING_CREDENTIALS", docs: "https://developers.mercadolivre.com.br",
    credentials: ["MELI_CLIENT_ID", "MELI_CLIENT_SECRET", "MELI_REFRESH_TOKEN"], rateLimit: "por app (varia por recurso)",
    howToSearch: "GET /sites/MLB/search?q= (Bearer token via OAuth refresh_token — client_credentials retorna 403).",
    howToPrice: "campo price; parcelas em installments.", howToBuyUrl: "permalink.",
    notes: "A busca pública rejeita tokens client_credentials (403). Requer login único via /api/auth/mercadolivre/authorize para obter o refresh_token; a partir daí a renovação é automática.",
  }),
  mk({ id: "shopee", label: "Shopee", country: "BR", source: "AFFILIATE_NETWORK", auth: "HMAC_SIGNED", official: true, needsApproval: true, approvalTimeDays: "7-30", baseState: "WAITING_APPROVAL", docs: "https://open.shopee.com/documents", credentials: ["SHOPEE_PARTNER_ID", "SHOPEE_PARTNER_KEY"], howToSearch: "Open Platform/Affiliate com assinatura HMAC-SHA256." }),
  mk({ id: "magalu", label: "Magazine Luiza", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://developers.magalu.com", credentials: ["MAGALU_AFFILIATE_TOKEN"], notes: "API de marketplace é p/ sellers; busca via feed de afiliados." }),
  mk({ id: "netshoes", label: "Netshoes", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com", credentials: ["NETSHOES_AFFILIATE_TOKEN"], notes: "Via rede de afiliados (Awin/Lomadee)." }),
  mk({ id: "amazon-br", label: "Amazon Brasil", country: "BR", source: "MARKETPLACE_API", auth: "AWS4_SIGNED", official: true, sandbox: true, needsApproval: true, approvalTimeDays: "aprovação Associates + 3 vendas/180d", baseState: "WAITING_APPROVAL", docs: "https://webservices.amazon.com/paapi5/documentation/", credentials: ["AMAZON_BR_ACCESS_KEY", "AMAZON_BR_SECRET_KEY", "AMAZON_BR_PARTNER_TAG"], howToSearch: "PA-API 5.0 SearchItems (assinatura AWS4)." }),
  mk({ id: "americanas", label: "Americanas", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.lomadee.com", notes: "Sem API pública de catálogo; via rede de afiliados." }),
  mk({ id: "casasbahia", label: "Casas Bahia", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.lomadee.com", notes: "Grupo Casas Bahia; via rede de afiliados." }),
  mk({ id: "pontofrio", label: "Ponto (Ponto Frio)", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.lomadee.com", notes: "Grupo Casas Bahia; via rede de afiliados." }),
  mk({ id: "kabum", label: "KaBuM!", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com", notes: "Programa de afiliados via rede." }),
  mk({ id: "carrefour-br", label: "Carrefour BR", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),
  mk({ id: "centauro", label: "Centauro", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com", notes: "Grupo SBF." }),
  mk({ id: "dafiti", label: "Dafiti", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),
  // ---------------- BRASIL · Marcas (via afiliados) ----------------
  mk({ id: "nike-br", label: "Nike", country: "BR", source: "BRAND_STORE", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://impact.com" }),
  mk({ id: "adidas-br", label: "Adidas", country: "BR", source: "BRAND_STORE", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),
  mk({ id: "decathlon-br", label: "Decathlon", country: "BR", source: "BRAND_STORE", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),
  mk({ id: "samsung-br", label: "Samsung", country: "BR", source: "BRAND_STORE", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://impact.com" }),
  mk({ id: "fastshop", label: "Fast Shop", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),
  mk({ id: "dell-br", label: "Dell", country: "BR", source: "BRAND_STORE", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.cj.com" }),
  mk({ id: "lenovo-br", label: "Lenovo", country: "BR", source: "BRAND_STORE", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://impact.com" }),
  mk({ id: "intelbras", label: "Intelbras", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),
  mk({ id: "positivo", label: "Positivo", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),
  mk({ id: "multilaser", label: "Multilaser", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.awin.com" }),

  // ---------------- INTERNACIONAL · Marketplaces ----------------
  mk({ id: "amazon", label: "Amazon (Global)", country: "INT", source: "MARKETPLACE_API", auth: "AWS4_SIGNED", official: true, sandbox: true, needsApproval: true, approvalTimeDays: "Associates + 3 vendas/180d", baseState: "WAITING_APPROVAL", docs: "https://webservices.amazon.com/paapi5/documentation/", credentials: ["AMAZON_ACCESS_KEY", "AMAZON_SECRET_KEY", "AMAZON_PARTNER_TAG"] }),
  mk({
    id: "ebay", label: "eBay", country: "INT", source: "MARKETPLACE_API", auth: "OAUTH2_CLIENT", official: true, sandbox: true, baseState: "WAITING_CREDENTIALS", docs: "https://developer.ebay.com/api-docs/buy/browse/overview.html",
    credentials: ["EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"], rateLimit: "~5.000 req/dia (Browse) no tier padrão",
    howToSearch: "Browse API GET /item_summary/search?q= (OAuth2 application token client_credentials).",
    howToImages: "image.imageUrl + additionalImages.", howToPrice: "price.value + price.currency.", howToBuyUrl: "itemWebUrl.",
    notes: "API oficial madura; só requer app keys (sem aprovação de vendas). Forte candidato a READY.",
  }),
  mk({ id: "aliexpress", label: "AliExpress", country: "INT", source: "AFFILIATE_NETWORK", auth: "HMAC_SIGNED", official: true, needsApproval: true, approvalTimeDays: "7-30", baseState: "WAITING_APPROVAL", docs: "https://portals.aliexpress.com", credentials: ["ALIEXPRESS_APP_KEY", "ALIEXPRESS_APP_SECRET"], howToSearch: "Open Platform/Portals: aliexpress.affiliate.product.query (assinado)." }),
  mk({ id: "walmart", label: "Walmart", country: "INT", source: "MARKETPLACE_API", auth: "API_KEY", official: true, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://walmart.io", credentials: ["WALMART_CONSUMER_ID", "WALMART_PRIVATE_KEY"], howToSearch: "Walmart.io Search API (assinatura por chave)." }),
  mk({
    id: "bestbuy", label: "Best Buy", country: "INT", source: "MARKETPLACE_API", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://bestbuyapis.github.io/api-documentation/",
    credentials: ["BESTBUY_API_KEY"], rateLimit: "~5 req/s, 50k/dia",
    howToSearch: "Products API GET /products((search=...))?apiKey= .", howToPrice: "salePrice.", howToReviews: "customerReviewAverage/Count.", howToBuyUrl: "url.",
    notes: "API oficial por API key (cadastro no developer portal).",
  }),
  mk({ id: "target", label: "Target", country: "INT", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://impact.com", notes: "Sem API pública de catálogo; via Impact (afiliados)." }),
  mk({ id: "newegg", label: "Newegg", country: "INT", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: false, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://www.cj.com", notes: "Marketplace API é p/ sellers; busca via afiliados (CJ)." }),
  mk({ id: "etsy", label: "Etsy", country: "INT", source: "MARKETPLACE_API", auth: "OAUTH2_CLIENT", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://developers.etsy.com/documentation/", credentials: ["ETSY_KEYSTRING"], rateLimit: "10 req/s, 10k/dia", howToSearch: "Open API v3 findAllListingsActive?keywords= (x-api-key).", notes: "API oficial v3; requer API key (aprovação de app leve)." }),
  mk({ id: "rakuten", label: "Rakuten", country: "INT", source: "AFFILIATE_NETWORK", auth: "OAUTH2_CLIENT", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://rakutenadvertising.com", credentials: ["RAKUTEN_CLIENT_ID", "RAKUTEN_CLIENT_SECRET"], howToSearch: "Rakuten Advertising Product Search API (OAuth)." }),
  mk({ id: "temu", label: "Temu", country: "INT", source: "MARKETPLACE_API", auth: "NONE", official: false, baseState: "NOT_SUPPORTED", docs: "-", notes: "Sem API/feed/afiliado oficial público. Scraping é proibido." }),
  mk({ id: "alibaba", label: "Alibaba", country: "INT", source: "MARKETPLACE_API", auth: "HMAC_SIGNED", official: true, needsApproval: true, baseState: "WAITING_APPROVAL", docs: "https://open.alibaba.com", credentials: ["ALIBABA_APP_KEY", "ALIBABA_APP_SECRET"], notes: "Alibaba Open Platform (ICBU) — assinado, aprovação." }),
  mk({ id: "openfoodfacts", label: "Open Food Facts", country: "GLOBAL", source: "OPEN_DATA", auth: "NONE", official: true, baseState: "READY", docs: "https://world.openfoodfacts.org/data", capabilities: OPEN, credentials: [], rateLimit: "uso responsável (User-Agent obrigatório)", howToSearch: "cgi/search.pl?search_terms= (aberto, sem chave).", howToPrice: "N/A (sem preço de loja).", notes: "Fonte real aberta; operacional (prova do pipeline)." }),
  mk({
    id: "apple", label: "Apple / iTunes", country: "GLOBAL", source: "MARKETPLACE_API", auth: "NONE", official: true, baseState: "READY",
    docs: "https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/",
    capabilities: { search: true, getProduct: true, images: true, price: true, stock: false, reviews: false, commission: false, affiliateLink: false },
    credentials: [], rateLimit: "~20 req/min (sem chave)",
    howToSearch: "GET https://itunes.apple.com/search?term=&country=BR (sem autenticação).",
    howToImages: "artworkUrl100 (upscale para 600x600).", howToPrice: "trackPrice/collectionPrice em BRL (country=BR).",
    howToBuyUrl: "trackViewUrl/collectionViewUrl (loja Apple).",
    notes: "Fonte OFICIAL real, operacional HOJE sem credenciais. Catálogo digital (música, apps, filmes, ebooks, audiobooks).",
  }),

  // ---------------- Redes de Afiliados (multiplicadores) ----------------
  mk({ id: "awin", label: "Awin", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "OAUTH2_CLIENT", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://wiki.awin.com/index.php/Product_Data_API", credentials: ["AWIN_OAUTH_TOKEN", "AWIN_PUBLISHER_ID"], rateLimit: "por token", howToSearch: "Product Data API / feeds de produtos por advertiser.", howToCommission: "commissionGroup/rate no feed.", howToAffiliateLink: "deep link com awinmid+awinaffid." }),
  mk({ id: "impact", label: "Impact.com", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://developer.impact.com", credentials: ["IMPACT_ACCOUNT_SID", "IMPACT_AUTH_TOKEN"], howToSearch: "Catalog API / Product Catalog por campaign." }),
  mk({ id: "cj", label: "CJ Affiliate", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, restStyle: "GRAPHQL", baseState: "WAITING_CREDENTIALS", docs: "https://developers.cj.com", credentials: ["CJ_PERSONAL_ACCESS_TOKEN", "CJ_WEBSITE_ID"], howToSearch: "GraphQL products query (Bearer PAT)." }),
  mk({ id: "rakuten-advertising", label: "Rakuten Advertising", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "OAUTH2_CLIENT", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://rakutenadvertising.com", credentials: ["RAKUTEN_ADV_CLIENT_ID", "RAKUTEN_ADV_CLIENT_SECRET"], howToSearch: "Product Search API (OAuth2)." }),
  mk({ id: "tradedoubler", label: "TradeDoubler", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://dev.tradedoubler.com", credentials: ["TRADEDOUBLER_TOKEN"], howToSearch: "Product API (token)." }),
  mk({ id: "partnerize", label: "Partnerize", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://developer.partnerize.com", credentials: ["PARTNERIZE_APP_KEY", "PARTNERIZE_USER_KEY"] }),
  mk({ id: "webgains", label: "Webgains", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://apidocs.webgains.com", credentials: ["WEBGAINS_API_KEY"] }),
  mk({ id: "flexoffers", label: "FlexOffers", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://www.flexoffers.com", credentials: ["FLEXOFFERS_API_KEY"] }),
  mk({ id: "shareasale", label: "ShareASale", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "HMAC_SIGNED", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://help.shareasale.com/hc/en-us/articles/360048857912", credentials: ["SHAREASALE_TOKEN", "SHAREASALE_SECRET", "SHAREASALE_AFFILIATE_ID"], howToSearch: "Product Database API (assinado)." }),
  mk({ id: "clickbank", label: "ClickBank", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://developer.clickbank.com", credentials: ["CLICKBANK_DEV_KEY", "CLICKBANK_CLERK_KEY"], notes: "Produtos digitais (Marketplace API)." }),
  mk({ id: "digistore24", label: "Digistore24", country: "GLOBAL", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://docs.digistore24.com", credentials: ["DIGISTORE24_API_KEY"], notes: "Produtos digitais." }),
  mk({ id: "hotmart", label: "Hotmart", country: "BR", source: "AFFILIATE_NETWORK", auth: "OAUTH2_CLIENT", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://developers.hotmart.com", credentials: ["HOTMART_CLIENT_ID", "HOTMART_CLIENT_SECRET"], notes: "Produtos digitais (BR)." }),
  mk({ id: "eduzz", label: "Eduzz", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://developers.eduzz.com", credentials: ["EDUZZ_PUBLIC_KEY", "EDUZZ_API_KEY"], notes: "Produtos digitais (BR)." }),
  mk({ id: "monetizze", label: "Monetizze", country: "BR", source: "AFFILIATE_NETWORK", auth: "API_KEY", official: true, baseState: "WAITING_CREDENTIALS", docs: "https://api.monetizze.com.br", credentials: ["MONETIZZE_API_KEY"], notes: "Produtos digitais (BR)." }),
];

export function specById(id: string): PlatformSpec | undefined {
  return PLATFORM_CATALOG.find((p) => p.id === id);
}
