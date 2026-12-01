/**
 * Shopee Afiliados (Brasil) — Affiliate Open API (GraphQL).
 *
 * NÃO confundir com a Shopee Open Platform (SHOPEE_PARTNER_ID/KEY): aquela é a
 * API de VENDEDOR (gerenciar a própria loja), não dá catálogo de terceiros nem
 * link de afiliado. Este conector usa o programa de Afiliados:
 *   - credenciais: AppID + Secret da seção "Open API" do painel de afiliado
 *     (affiliate.shopee.com.br) — SHOPEE_AFFILIATE_APP_ID / SHOPEE_AFFILIATE_SECRET;
 *   - catálogo: query `productOfferV2(keyword, sortType, page, limit)`;
 *   - link: `offerLink` de cada oferta já é o link de afiliado rastreado.
 *
 * Assinatura (confirmada em cliente open-source da mesma API):
 *   Authorization: SHA256 Credential=<appId>, Signature=<sha256hex(appId+ts+body+secret)>, Timestamp=<ts>
 * onde `body` é EXATAMENTE a string JSON enviada.
 *
 * Endpoint BR e campos do productOfferV2 vêm de documentação de terceiros —
 * confirmar no painel de afiliado antes de ligar em produção (ver docs).
 * Sem credencial: isConfigured()=false e nunca chama a rede.
 */
import { createHash } from "crypto";
import type { ProductQuery } from "@/engines/product-index/repository";
import type { Product } from "@/engines/product-index/types";
import type { MarketplaceConnector } from "../connector";
import { runConnector } from "../logging";

export const SHOPEE_AFFILIATE_ENDPOINT = "https://open-api.affiliate.shopee.com.br/graphql";
const TIMEOUT_MS = 6000;
const LIMIT = 20;

export type GraphqlPoster = (url: string, body: string, headers: Record<string, string>) => Promise<{ status: number; json: unknown }>;

const defaultPoster: GraphqlPoster = async (url, body, headers) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: "POST", body, headers, signal: controller.signal });
    return { status: res.status, json: await res.json().catch(() => null) };
  } finally {
    clearTimeout(timer);
  }
};

export function signShopeeAffiliate(appId: string, timestamp: number, body: string, secret: string): string {
  return createHash("sha256").update(`${appId}${timestamp}${body}${secret}`).digest("hex");
}

export interface ShopeeOfferNode {
  itemId?: number | string;
  productName?: string;
  priceMin?: string | number;
  priceMax?: string | number;
  price?: string | number;
  imageUrl?: string;
  offerLink?: string;
  productLink?: string;
  shopName?: string;
  commissionRate?: string | number;
  ratingStar?: string | number;
  sales?: number;
}

export function buildProductOfferQuery(keyword: string, limit = LIMIT): string {
  // JSON.stringify gera um literal de string válido em GraphQL (aspas/escapes).
  return `{ productOfferV2(keyword: ${JSON.stringify(keyword)}, sortType: 1, page: 1, limit: ${limit}) { nodes { itemId productName priceMin priceMax imageUrl offerLink productLink shopName commissionRate ratingStar sales } pageInfo { page limit hasNextPage } } }`;
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : NaN;
}

/** Normalizador puro (testável sem rede). Descarta nó sem link de afiliado, título ou preço. */
export function normalizeShopeeOffers(nodes: ShopeeOfferNode[]): Product[] {
  const out: Product[] = [];
  const seen = new Set<string>();
  for (const n of nodes) {
    const id = String(n.itemId ?? "");
    const title = (n.productName ?? "").trim();
    const price = Number.isFinite(num(n.priceMin)) ? num(n.priceMin) : num(n.price);
    const link = n.offerLink?.trim();
    if (!id || !title || !link || !Number.isFinite(price) || price <= 0 || seen.has(id)) continue;
    if (!/^https:\/\//.test(link)) continue; // só link afiliado https real
    seen.add(id);
    const rating = num(n.ratingStar);
    out.push({
      id: `shopee:${id}`,
      title,
      description: title,
      brand: { id: "shopee-b-generic", name: "Shopee", slug: "shopee" },
      category: { id: "shopee-c-geral", name: "Geral", slug: "geral" },
      imageUrl: (n.imageUrl ?? "").replace(/^http:/, "https:"),
      attributes: n.shopName ? { loja: n.shopName } : {},
      rating: Number.isFinite(rating) ? Math.max(0, Math.min(5, rating)) : 0,
      ratingCount: 0,
      popularity: typeof n.sales === "number" ? Math.min(100, Math.round(Math.log10(1 + n.sales) * 20)) : 0,
      offers: [
        {
          id: `shopee-o-${id}`,
          store: n.shopName ? `Shopee · ${n.shopName}` : "Shopee",
          connector: "shopee-affiliate",
          priceBRL: price,
          url: link,
          inStock: true,
          freeShipping: false,
          installments: null,
        },
      ],
    });
  }
  return out;
}

export class ShopeeAffiliateConnector implements MarketplaceConnector {
  readonly id = "shopee-affiliate";
  readonly label = "Shopee Afiliados";

  constructor(private readonly post: GraphqlPoster = defaultPoster) {}

  isConfigured(): boolean {
    return Boolean(process.env.SHOPEE_AFFILIATE_APP_ID?.trim() && process.env.SHOPEE_AFFILIATE_SECRET?.trim());
  }

  async search(query: ProductQuery): Promise<Product[]> {
    if (!this.isConfigured()) return [];
    const keyword = (query.keywords ?? []).join(" ").trim();
    if (!keyword) return [];
    const { products } = await runConnector(this.id, () => this.fetchOffers(keyword));
    return products;
  }

  private async fetchOffers(keyword: string): Promise<Product[]> {
    const appId = process.env.SHOPEE_AFFILIATE_APP_ID!.trim();
    const secret = process.env.SHOPEE_AFFILIATE_SECRET!.trim();
    const body = JSON.stringify({ query: buildProductOfferQuery(keyword) });
    const ts = Math.floor(Date.now() / 1000);
    const signature = signShopeeAffiliate(appId, ts, body, secret);
    const { status, json } = await this.post(SHOPEE_AFFILIATE_ENDPOINT, body, {
      "content-type": "application/json",
      authorization: `SHA256 Credential=${appId}, Signature=${signature}, Timestamp=${ts}`,
    });
    const data = json as { data?: { productOfferV2?: { nodes?: ShopeeOfferNode[] } }; errors?: Array<{ message?: string }> } | null;
    if (status !== 200 || data?.errors?.length) {
      // Mensagem da API (nunca credencial) — útil para descobrir campo/assinatura errados ao ativar.
      throw new Error(`shopee-affiliate HTTP ${status}: ${data?.errors?.map((e) => e.message).join("; ") ?? "sem corpo"}`);
    }
    return normalizeShopeeOffers(data?.data?.productOfferV2?.nodes ?? []);
  }
}
