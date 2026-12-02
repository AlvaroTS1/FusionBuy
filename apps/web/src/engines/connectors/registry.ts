/**
 * Connectors · Registry
 * Reune todos os conectores independentes. O Search agrega os conectores
 * CONFIGURADOS. Cada um entra automaticamente quando ganhar credenciais/integracao.
 */
import type { ProductRepository } from "@/engines/product-index/repository";
import type { ConnectorStatus, MarketplaceConnector } from "./connector";
import { SeedConnector } from "./seed-connector";
import { MercadoLivreConnector } from "./mercadolivre-connector";
import { GoogleShoppingConnector } from "./google-shopping-connector";
import { ShopeeAffiliateConnector } from "./shopee-affiliate/shopee-affiliate-connector";
import { MagaluConnector } from "./magalu-connector";
import { NetshoesConnector } from "./netshoes-connector";
import { AmazonConnector } from "./amazon-connector";
import { AliExpressConnector } from "./aliexpress-connector";
import { OpenFoodFactsConnector } from "./openfoodfacts-connector";
import { PROVIDER_CATALOG, reportFor, type IntegrationStatus, type ProviderReport } from "./provider-catalog";
// Sprint 7 — Universal Commerce Hub (aditivo; não altera o caminho de busca legado).
import { PLATFORM_CATALOG } from "./platform-catalog";
import { CatalogAdapter } from "./catalog-adapter";
import { EbayConnector } from "./ebay-connector";
import { AppleConnector } from "./apple-connector";
import { AwinConnector } from "./awin";
import { OfficialFeedConnector } from "./official-feed-connector";
import { sourceInfo } from "./source-info";
import type { AdapterHealth, PlatformSpec, UniversalConnector } from "./universal-connector";

export type SearchMarket = "BR" | "international";

/** Fontes internacionais liberadas explicitamente (ex.: "ebay"). */
function enabledInternationalSources(): Set<string> {
  return new Set((process.env.SEARCH_INTERNATIONAL_SOURCES ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
}

/**
 * Brasil: só fontes brasileiras OU internacionais com comissão rastreada
 * (ex.: AliExpress via programa de afiliados). eBay (INT, sem comissão) só
 * com liberação explícita. Modalidade internacional: todas.
 */
export function isSearchableInMarket(connectorId: string, market: SearchMarket = "BR"): boolean {
  if (market === "international") return true;
  const info = sourceInfo(connectorId);
  if (info.region === "BR") return true;
  return info.monetized || enabledInternationalSources().has(connectorId);
}

// Adapters bespoke que sobrescrevem o CatalogAdapter genérico (integração real).
const BESPOKE: Record<string, () => UniversalConnector> = {
  ebay: () => new EbayConnector(),
  apple: () => new AppleConnector(),
};

export class ConnectorRegistry {
  private readonly connectors: MarketplaceConnector[];
  // Fontes OFICIAIS de Commerce Search (Sprint 8) — reais/ready, sem afiliados.
  private readonly official: MarketplaceConnector[];
  private readonly hub: UniversalConnector[];
  private readonly awin: AwinConnector;

  constructor(repo: ProductRepository) {
    // Caminho de busca legado (Sprint 3) — comportamento inalterado.
    this.connectors = [
      new SeedConnector(repo),
      new MercadoLivreConnector(),
      new AmazonConnector(),
      new MagaluConnector(),
      new NetshoesConnector(),
      // Shopee: programa de AFILIADOS (catálogo + link rastreado). O antigo
      // ShopeeConnector (Open Platform = API de vendedor) nunca buscou nada e
      // aparecia como "configurado" só por ter SHOPEE_PARTNER_ID — saiu da busca.
      new ShopeeAffiliateConnector(),
      new AliExpressConnector(),
      new GoogleShoppingConnector(),
      new OpenFoodFactsConnector(),
    ];

    // Fontes oficiais de Commerce Search: eBay (aguarda credencial) e Awin
    // (descoberta automática de merchants aprovados via API real).
    //
    // Apple/iTunes foi REMOVIDO da busca definitivamente: é um catálogo de
    // música/mídia, não de produtos de e-commerce. Ele poluía os resultados
    // ("notebook" → álbum, "SSD" → faixa de rock). A classe AppleConnector
    // continua existindo (conector experimental), mas NUNCA entra em all()/
    // active() — jamais participa da busca do usuário.
    this.awin = new AwinConnector();
    // Operação Feed Engine: catálogo oficial sincronizado (banco local, nunca
    // baixa feed durante a busca) — independente do AwinConnector acima, que
    // permanece intocado (seu problema era o endpoint de download, não a
    // descoberta de merchants).
    this.official = [new EbayConnector(), this.awin, new OfficialFeedConnector()];

    // Hub universal: um adapter por plataforma do catálogo (bespoke ou genérico).
    this.hub = PLATFORM_CATALOG.map((spec) => (BESPOKE[spec.id] ? BESPOKE[spec.id]() : new CatalogAdapter(spec)));
  }

  all(): MarketplaceConnector[] {
    return [...this.connectors, ...this.official];
  }

  /**
   * Conectores consultados na busca. Mercado padrão = Brasil: fonte
   * INTERNACIONAL e SEM comissão (hoje: eBay EUA — sem EPN, preço convertido
   * sem frete/importação) fica FORA da busca e do ranking, mas continua
   * configurada e saudável (credenciais intactas). Reativação futura numa
   * modalidade internacional: SEARCH_INTERNATIONAL_SOURCES=ebay (lista por
   * vírgula) ou market "international". Ver isSearchableInMarket.
   */
  active(market: SearchMarket = "BR"): MarketplaceConnector[] {
    return [...this.connectors, ...this.official].filter((c) => c.isConfigured() && isSearchableInMarket(c.id, market));
  }

  status(): ConnectorStatus[] {
    return [...this.connectors, ...this.official].map((c) => ({ id: c.id, label: c.label, configured: c.isConfigured(), searchable: isSearchableInMarket(c.id), source: sourceInfo(c.id) }));
  }

  /**
   * Relatorio de integracao: combina o catalogo oficial (provider-catalog) com o
   * estado real de configuracao. Se um conector esta configurado agora, o status
   * efetivo vira READY; senao, mantem o status planejado do catalogo.
   */
  report(): Array<ProviderReport & { configuredNow: boolean; effectiveStatus: IntegrationStatus }> {
    return this.connectors.map((c) => {
      const base = reportFor(c.id) ?? fallbackReport(c);
      const configuredNow = c.isConfigured();
      const effectiveStatus: IntegrationStatus = configuredNow ? "READY" : base.status;
      return { ...base, configuredNow, effectiveStatus };
    });
  }

  catalog(): ProviderReport[] {
    return PROVIDER_CATALOG;
  }

  /** Acesso direto ao conector Awin (Sprint 15) — health/programmes reais. */
  awinConnector(): AwinConnector {
    return this.awin;
  }

  // ---------------- Universal Commerce Hub (Sprint 7) ----------------

  /** Todos os adapters universais (um por plataforma do catálogo). */
  hubAdapters(): UniversalConnector[] {
    return this.hub;
  }

  /** Catálogo completo de plataformas (o "relatório" como dado). */
  platformCatalog(): PlatformSpec[] {
    return PLATFORM_CATALOG;
  }

  /** Health monitor: saúde de cada adapter + resumo por estado. */
  async healthReport(): Promise<{
    generatedAt: string;
    total: number;
    summary: Record<string, number>;
    adapters: AdapterHealth[];
  }> {
    const adapters = await Promise.all(this.hub.map((a) => a.health()));
    const summary: Record<string, number> = {};
    for (const h of adapters) summary[h.state] = (summary[h.state] ?? 0) + 1;
    return { generatedAt: new Date().toISOString(), total: adapters.length, summary, adapters };
  }
}

function fallbackReport(c: MarketplaceConnector): ProviderReport {
  return {
    id: c.id,
    label: c.label,
    officialApi: false,
    developerProgram: false,
    affiliateProgram: false,
    productFeed: false,
    credentials: [],
    howToIntegrate: "—",
    limitations: "—",
    status: "NOT_AVAILABLE",
  };
}
