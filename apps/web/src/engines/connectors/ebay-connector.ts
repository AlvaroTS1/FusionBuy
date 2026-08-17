/**
 * Connectors · eBay (bespoke, API oficial Browse)
 * OAuth2 client_credentials (application token) via TokenManager + Browse API.
 * Code-complete: opera assim que EBAY_CLIENT_ID/SECRET forem configurados.
 * Estado atual: WAITING_CREDENTIALS (só requer app keys, sem aprovação de vendas).
 */
import type { Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";
import { specById } from "./platform-catalog";
import { UniversalAdapter } from "./universal-adapter";
import { defaultHttp, type HttpClient } from "./http";
import { TokenManager } from "./token-manager";
import { FxRateProvider } from "./currency";
import { normalizeEbay, type EbaySearchResponse } from "./normalizers/ebay";

const OAUTH_URL = "https://api.ebay.com/identity/v1/oauth2/token";
const BROWSE_URL = "https://api.ebay.com/buy/browse/v1/item_summary/search";
const SCOPE = "https://api.ebay.com/oauth/api_scope";

export class EbayConnector extends UniversalAdapter {
  private readonly tokens: TokenManager;
  private readonly fx: FxRateProvider;

  constructor(private readonly http: HttpClient = defaultHttp) {
    super(specById("ebay")!);
    this.fx = new FxRateProvider(http);
    this.tokens = new TokenManager(async () => {
      const id = process.env.EBAY_CLIENT_ID ?? "";
      const secret = process.env.EBAY_CLIENT_SECRET ?? "";
      const basic = Buffer.from(`${id}:${secret}`).toString("base64");
      return this.http.postForm<{ access_token: string; expires_in: number }>(
        OAUTH_URL,
        { grant_type: "client_credentials", scope: SCOPE },
        { headers: { authorization: `Basic ${basic}` } },
      );
    });
  }

  protected async doAuthenticate(): Promise<boolean> {
    if (!this.hasCredentials()) return false;
    await this.tokens.getAccessToken();
    return true;
  }

  protected async doSearch(query: ProductQuery): Promise<Product[]> {
    const terms = [query.brand, ...(query.keywords ?? [])].filter(Boolean).join(" ").trim();
    if (!terms) return [];

    const token = await this.tokens.getAccessToken();
    let url = `${BROWSE_URL}?q=${encodeURIComponent(terms)}&limit=20`;
    if (query.priceMax != null) url += `&filter=price:[..${Math.floor(query.priceMax)}]`;

    const data = await this.http.getJson<EbaySearchResponse>(url, {
      headers: { authorization: `Bearer ${token}`, "X-EBAY-C-MARKETPLACE-ID": "EBAY_US" },
    });
    const usdBrlRate = await this.fx.getUsdToBrlRate();
    return normalizeEbay(data, { usdBrlRate });
  }
}
