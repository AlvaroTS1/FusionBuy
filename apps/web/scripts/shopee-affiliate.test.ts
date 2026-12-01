/**
 * Shopee Afiliados — sem rede: assinatura, query, normalização e isolamento de falha.
 *   npx tsx scripts/shopee-affiliate.test.ts
 */
import { createHash } from "crypto";
import {
  ShopeeAffiliateConnector, buildProductOfferQuery, normalizeShopeeOffers, signShopeeAffiliate, SHOPEE_AFFILIATE_ENDPOINT,
  type GraphqlPoster,
} from "../src/engines/connectors/shopee-affiliate/shopee-affiliate-connector";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

async function main() {
  console.log("\n[1] Assinatura = sha256(appId + ts + body + secret)");
  const expected = createHash("sha256").update("123" + "1700000000" + '{"query":"x"}' + "s3cr3t").digest("hex");
  check("hex sha256 igual ao cliente de referência", signShopeeAffiliate("123", 1700000000, '{"query":"x"}', "s3cr3t") === expected);

  console.log("\n[2] Query GraphQL escapa a busca");
  const q = buildProductOfferQuery('fone "bluetooth"');
  check("aspas escapadas", q.includes('keyword: "fone \\"bluetooth\\""'));
  check("pede offerLink e priceMin", q.includes("offerLink") && q.includes("priceMin"));

  console.log("\n[3] Normalização");
  const products = normalizeShopeeOffers([
    { itemId: 1, productName: "Fone Bluetooth X", priceMin: "89.90", offerLink: "https://s.shopee.com.br/abc", shopName: "Loja Y", ratingStar: "4.8", sales: 1200, imageUrl: "http://cf.shopee.com.br/i.jpg" },
    { itemId: 1, productName: "duplicado", priceMin: "10", offerLink: "https://s.shopee.com.br/dup" },
    { itemId: 2, productName: "Sem link", priceMin: "10" },
    { itemId: 3, productName: "Preço zero", priceMin: "0", offerLink: "https://s.shopee.com.br/z" },
    { itemId: 4, productName: "Link http", priceMin: "5", offerLink: "http://inseguro" },
  ]);
  check("só 1 produto válido", products.length === 1);
  const p = products[0];
  check("id shopee:1", p.id === "shopee:1");
  check("preço 89.9", p.offers[0].priceBRL === 89.9);
  check("url é o offerLink afiliado", p.offers[0].url === "https://s.shopee.com.br/abc");
  check("connector shopee-affiliate (doméstico, não vira 'importado')", p.offers[0].connector === "shopee-affiliate");
  check("loja exibida", p.offers[0].store === "Shopee · Loja Y");
  check("imagem forçada https", p.imageUrl.startsWith("https://"));

  console.log("\n[4] Sem credencial nunca chama a rede");
  delete process.env.SHOPEE_AFFILIATE_APP_ID;
  delete process.env.SHOPEE_AFFILIATE_SECRET;
  let called = false;
  const spy: GraphqlPoster = async () => { called = true; return { status: 200, json: {} }; };
  const off = new ShopeeAffiliateConnector(spy);
  check("isConfigured false", !off.isConfigured());
  check("search [] e sem rede", (await off.search({ keywords: ["fone"] } as any)).length === 0 && !called);

  console.log("\n[5] Com credencial: header correto e resultado normalizado");
  process.env.SHOPEE_AFFILIATE_APP_ID = "123";
  process.env.SHOPEE_AFFILIATE_SECRET = "s3cr3t";
  let seen: { url: string; body: string; headers: Record<string, string> } | null = null;
  const ok: GraphqlPoster = async (url, body, headers) => {
    seen = { url, body, headers };
    return { status: 200, json: { data: { productOfferV2: { nodes: [{ itemId: 9, productName: "Air Fryer Z", priceMin: "299", offerLink: "https://s.shopee.com.br/q" }] } } } };
  };
  const on = new ShopeeAffiliateConnector(ok);
  const res = await on.search({ keywords: ["air", "fryer"] } as any);
  check("1 produto", res.length === 1 && res[0].title === "Air Fryer Z");
  check("endpoint BR", seen!.url === SHOPEE_AFFILIATE_ENDPOINT);
  const m = /^SHA256 Credential=123, Signature=([0-9a-f]{64}), Timestamp=(\d+)$/.exec(seen!.headers.authorization);
  check("header Authorization no formato SHA256", Boolean(m));
  check("assinatura bate com o corpo enviado", Boolean(m) && m![1] === signShopeeAffiliate("123", Number(m![2]), seen!.body, "s3cr3t"));
  check("segredo nunca vai no corpo/header em claro", !seen!.body.includes("s3cr3t") && !seen!.headers.authorization.includes("s3cr3t"));

  console.log("\n[6] Erro da API vira [] (não derruba a busca)");
  const bad = new ShopeeAffiliateConnector(async () => ({ status: 200, json: { errors: [{ message: "invalid signature" }] } }));
  check("erro GraphQL -> []", (await bad.search({ keywords: ["x"] } as any)).length === 0);
  const boom = new ShopeeAffiliateConnector(async () => { throw new Error("rede caiu"); });
  check("exceção de rede -> []", (await boom.search({ keywords: ["x"] } as any)).length === 0);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  process.exit(failed > 0 ? 1 : 0);
}
main();
