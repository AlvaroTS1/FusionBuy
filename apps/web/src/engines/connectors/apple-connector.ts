/**
 * Connectors · Apple / iTunes (bespoke, API oficial de busca)
 * Fonte OFICIAL real, operacional HOJE sem credenciais (iTunes Search API).
 * Estado: READY. Retorna produtos reais da loja Apple (preço BRL, imagem, link).
 * É Commerce Search puro — sem afiliados, sem viés de comissão.
 */
import type { Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";
import { specById } from "./platform-catalog";
import { UniversalAdapter } from "./universal-adapter";
import { defaultHttp, type HttpClient } from "./http";
import { normalizeItunes, type ItunesResponse } from "./normalizers/itunes";

const SEARCH_URL = "https://itunes.apple.com/search";
const LOOKUP_URL = "https://itunes.apple.com/lookup";

export class AppleConnector extends UniversalAdapter {
  constructor(private readonly http: HttpClient = defaultHttp) {
    // Rate conservador (~limite 20/min) + cache 5min para respeitar a API oficial.
    super(specById("apple")!, { ratePerSec: 0.5, rateBurst: 5, cacheTtlMs: 300_000, timeoutMs: 8000 });
  }

  protected async doSearch(query: ProductQuery): Promise<Product[]> {
    const terms = [query.brand, ...(query.keywords ?? [])].filter(Boolean).join(" ").trim();
    if (!terms) return [];

    // media=music: catálogo real com PREÇO consistente (evita ruído de podcasts grátis).
    const url = `${SEARCH_URL}?term=${encodeURIComponent(terms)}&country=BR&limit=20&media=music`;
    const data = await this.http.getJson<ItunesResponse>(url, { headers: { accept: "application/json" } });

    let products = normalizeItunes(data);
    if (query.priceMax != null) {
      const { bestPrice } = await import("@/engines/product-index/types");
      products = products.filter((p) => bestPrice(p) <= query.priceMax!);
    }
    return products;
  }

  protected async doGetProduct(externalId: string): Promise<Product | null> {
    const id = externalId.replace(/^apple:/, "");
    const data = await this.http.getJson<ItunesResponse>(`${LOOKUP_URL}?id=${encodeURIComponent(id)}&country=BR`, {
      headers: { accept: "application/json" },
    });
    return normalizeItunes(data)[0] ?? null;
  }
}
