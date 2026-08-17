/**
 * Connectors · Open Food Facts (integracao real e aberta)
 * Fonte oficial, sem credenciais. PROVA de que o pipeline (busca paralela ->
 * normalizacao -> dedup -> ranking) funciona com dados REAIS ao vivo.
 * Desligado por padrao; habilite com FEATURE_OPENFOODFACTS=on.
 */
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import { ExternalConnector } from "./external-base";
import type { HttpClient } from "./http";
import { normalizeOpenFoodFacts, type OffSearchResponse } from "./normalizers/openfoodfacts";

const BASE = "https://world.openfoodfacts.org/cgi/search.pl";
const UA = "FusionBuyAI/0.1 (contato: dev@fusionbuy.local)"; // exigido pela politica da OFF

export class OpenFoodFactsConnector extends ExternalConnector {
  readonly id = "openfoodfacts";
  readonly label = "Open Food Facts";

  constructor(http?: HttpClient) {
    super(http);
  }

  isConfigured(): boolean {
    return (process.env.FEATURE_OPENFOODFACTS ?? "").toLowerCase() === "on";
  }

  protected async fetchFromPartner(query: ProductQuery): Promise<Product[]> {
    const terms = (query.keywords ?? []).join(" ").trim() || query.brand || "";
    if (!terms) return [];

    const url =
      `${BASE}?search_terms=${encodeURIComponent(terms)}` +
      `&search_simple=1&action=process&json=1&page_size=20`;

    const data = await this.http.getJson<OffSearchResponse>(url, {
      headers: { "user-agent": UA },
      timeoutMs: 8000,
    });
    return normalizeOpenFoodFacts(data);
  }
}
