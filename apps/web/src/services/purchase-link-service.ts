/**
 * PurchaseLinkService (Sprint 14)
 * Serviço de aplicação (NÃO é um motor): pega a melhor oferta de um Product e
 * pede ao Fusion Commerce Link Engine para resolver a URL de compra.
 *
 * Responsabilidade única: Product -> purchaseUrl -> Link Engine -> resolvedUrl.
 * Sem lógica adicional. Nunca lança, nunca bloqueia: qualquer falha ou demora
 * acima de 150ms devolve a URL original da oferta. O resto do sistema só
 * enxerga a string final — nunca sabe se existe afiliado, qual provider
 * resolveu, ou se houve fallback.
 */
import { bestOffer, type Product } from "@/engines/product-index/types";
import type { LinkResolver } from "@/engines/link-engine/resolver";
import { serverLinkResolver } from "@/lib/server-link-engine";

const MAX_RESOLUTION_MS = 150;

/** Só a parte do LinkResolver que este serviço usa — facilita injeção em testes. */
type Resolver = Pick<LinkResolver, "resolve">;

function timeoutNull(ms: number): Promise<null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms));
}

/** Resolve a URL de compra de um produto. Nunca lança; fallback = URL original. */
export async function resolvePurchaseUrl(product: Product, resolver: Resolver = serverLinkResolver): Promise<string | null> {
  const offer = bestOffer(product);
  if (!offer) return null;
  try {
    const result = await Promise.race([resolver.resolve(offer.url), timeoutNull(MAX_RESOLUTION_MS)]);
    return result?.resolvedUrl ?? offer.url;
  } catch {
    return offer.url;
  }
}

/** Resolve em lote (paralelo), preservando a ordem da lista de entrada. */
export async function resolvePurchaseUrls(products: Product[], resolver: Resolver = serverLinkResolver): Promise<Array<string | null>> {
  return Promise.all(products.map((p) => resolvePurchaseUrl(p, resolver)));
}
