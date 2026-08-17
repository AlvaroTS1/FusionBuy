/**
 * Connectors · Base para conectores externos (adapter)
 * Enquanto nao houver API/feed autorizado + credenciais, o conector nao busca.
 * Isto prepara a estrutura de integracao SEM inserir chaves no codigo e SEM raspagem.
 *
 * A base agora: (1) recebe um HttpClient injetavel (testes) e (2) instrumenta cada
 * busca (tempo, quantidade, status, falhas) sem tocar o SearchEngine.
 */
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import type { MarketplaceConnector } from "./connector";
import { defaultHttp, type HttpClient } from "./http";
import { runConnector } from "./logging";

export abstract class ExternalConnector implements MarketplaceConnector {
  abstract readonly id: string;
  abstract readonly label: string;

  constructor(protected readonly http: HttpClient = defaultHttp) {}

  /** Sobrescrito por cada conector: checa se as credenciais/integracao existem. */
  abstract isConfigured(): boolean;

  /**
   * Ponto de extensao: chamada a API/feed autorizado do parceiro.
   * Por padrao retorna [] (adapter preparado, ainda sem integracao ativa).
   */
  protected async fetchFromPartner(_query: ProductQuery): Promise<Product[]> {
    return [];
  }

  async search(query: ProductQuery): Promise<Product[]> {
    if (!this.isConfigured()) return []; // adapter preparado, sem credenciais
    const { products } = await runConnector(this.id, () => this.fetchFromPartner(query));
    return products;
  }
}
