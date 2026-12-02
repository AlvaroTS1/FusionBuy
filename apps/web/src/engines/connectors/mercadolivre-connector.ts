/**
 * Connectors · Mercado Livre (integracao oficial via API)
 * Fluxo: OAuth authorization_code (login unico) -> refresh_token (renovacao
 * automatica) -> GET /sites/MLB/search. A API de busca do Mercado Livre REJEITA
 * tokens obtidos via client_credentials (403) — exige token com contexto de
 * usuario. Por isso o grant usado aqui e refresh_token, alimentado pelo
 * MELI_REFRESH_TOKEN obtido uma unica vez via /api/auth/mercadolivre/authorize.
 * Code-ready: opera assim que MELI_CLIENT_ID/SECRET/MELI_REFRESH_TOKEN existirem.
 */
import { config } from "@/kernel/config";
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import { ExternalConnector } from "./external-base";
import type { HttpClient } from "./http";
import { TokenManager } from "./token-manager";
import { normalizeMercadoLivre, type MeliSearchResponse } from "./normalizers/mercadolivre";

const BASE = "https://api.mercadolibre.com";
const SITE = "MLB"; // Brasil

export class MercadoLivreConnector extends ExternalConnector {
  readonly id = "mercadolivre";
  readonly label = "Mercado Livre";

  private readonly tokens: TokenManager;

  constructor(http?: HttpClient) {
    super(http);
    this.tokens = new TokenManager(
      async (refreshToken) => {
        if (!refreshToken) throw new Error("MELI_REFRESH_TOKEN ausente (login unico necessario)");
        return this.http.postForm<{ access_token: string; expires_in: number; refresh_token?: string }>(
          `${BASE}/oauth/token`,
          {
            grant_type: "refresh_token",
            client_id: config.connectors.meliClientId,
            client_secret: config.connectors.meliClientSecret,
            refresh_token: refreshToken,
          },
        );
      },
      config.connectors.meliRefreshToken || undefined,
    );
  }

  /**
   * Desligado por padrão (02/12/2026). Os Termos do Programa de Desenvolvedores
   * do Mercado Livre (cl. 2 e 5.2) vedam usar a API em serviço que concorra com
   * o ML e combinar o conteúdo dele com o de terceiros — exatamente o que um
   * comparador multiloja faz. Só volta a buscar com autorização EXPRESSA do ML,
   * registrada em MELI_API_COMPARATOR_AUTHORIZED=true (ver
   * docs/INTEGRACAO_AFILIADOS_MERCADO_LIVRE.md). Além disso, /sites/MLB/search?q=
   * não é mais um recurso documentado (403 em toda busca).
   */
  static comparatorUseAuthorized(): boolean {
    return (process.env.MELI_API_COMPARATOR_AUTHORIZED ?? "").trim().toLowerCase() === "true";
  }

  isConfigured(): boolean {
    if (!MercadoLivreConnector.comparatorUseAuthorized()) return false;
    return Boolean(
      config.connectors.meliClientId && config.connectors.meliClientSecret && config.connectors.meliRefreshToken,
    );
  }

  protected async fetchFromPartner(query: ProductQuery): Promise<Product[]> {
    const terms = [query.brand, ...(query.keywords ?? [])].filter(Boolean).join(" ").trim();
    if (!terms) return [];

    const token = await this.tokens.getAccessToken();
    let url = `${BASE}/sites/${SITE}/search?q=${encodeURIComponent(terms)}&limit=20`;
    if (query.priceMax != null) url += `&price=*-${Math.floor(query.priceMax)}`;

    const data = await this.http.getJson<MeliSearchResponse>(url, {
      headers: { authorization: `Bearer ${token}` },
    });
    return normalizeMercadoLivre(data);
  }
}
