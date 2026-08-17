/**
 * Official Feed Connector (Operação Feed Engine)
 * Adapter FINO que satisfaz a interface MarketplaceConnector já existente —
 * não é o AwinConnector antigo (que não foi tocado) e não duplica nada dele.
 * search() lê SÓ do banco local do Feed Engine (getFeedStore) — nunca baixa
 * feed, nunca chama rede. Se a instância estiver fria e nenhum sync tiver
 * rodado ainda, devolve [] honestamente (nunca trava a busca).
 */
import type { Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";
import type { MarketplaceConnector } from "./connector";
import { getFeedStore } from "@/engines/feed/store";
import { feedConfig } from "@/engines/feed/config";

export class OfficialFeedConnector implements MarketplaceConnector {
  readonly id = "awin-feed";
  readonly label = "Lojas Oficiais (Awin Feed)";

  // Merchants são descobertos dinamicamente (discovery.ts) — isConfigured()
  // só precisa saber se a feature está ligada (chave presente). Sem produtos
  // sincronizados ainda, search() abaixo devolve [] honestamente.
  isConfigured(): boolean {
    return feedConfig.hasCredentials;
  }

  async search(query: ProductQuery): Promise<Product[]> {
    if (!this.isConfigured()) return [];
    return getFeedStore().search(query);
  }
}
