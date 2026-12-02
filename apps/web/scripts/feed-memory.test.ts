/*
 * Sincronização por fingerprint (correção do estouro de memória da Dafiti,
 * 01/12/2026). Roda o syncMerchant de ponta a ponta com o download simulado:
 * confere novos, alterados, inalterados, removidos e duplicados no feed.
 */
import { gzipSync } from "node:zlib";
import { FeedRegistry } from "../src/engines/feed/registry";
import { InMemoryFeedStore } from "../src/engines/feed/store";
import { fingerprint, relevantlyEqual } from "../src/engines/feed/importer";
import type { FeedMerchantConfig, FeedProductRecord } from "../src/engines/feed/types";

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };

const MERCHANT: FeedMerchantConfig = { merchantKey: "loja-teste", merchantName: "Loja Teste", awinAdvertiserId: 1, feedId: "999" };
const rec = (id: string, price: number, extra: Partial<FeedProductRecord> = {}): FeedProductRecord => ({
  merchantKey: MERCHANT.merchantKey, merchantName: MERCHANT.merchantName, externalId: id, gtin: null,
  title: `Produto ${id}`, description: "descrição longa", brand: "Marca", category: "Cat",
  priceBRL: price, imageUrl: `https://img/${id}.jpg`, deeplink: `https://www.awin1.com/${id}`, inStock: true, ...extra,
});

async function main() {
  console.log("\n[1] fingerprint equivale a relevantlyEqual");
  const a = rec("1", 10);
  check("mesmo conteúdo -> mesma fingerprint", fingerprint(a) === fingerprint(rec("1", 10, { description: "outra descrição" })));
  for (const [campo, b] of [
    ["preço", { ...a, priceBRL: 11 }], ["título", { ...a, title: "x" }], ["estoque", { ...a, inStock: false }],
    ["gtin", { ...a, gtin: "789" }], ["link", { ...a, deeplink: "https://y" }], ["imagem", { ...a, imageUrl: "https://z" }],
    ["marca", { ...a, brand: "B" }], ["categoria", { ...a, category: "C" }],
  ] as const) {
    check(`mudança de ${campo} muda a fingerprint (e relevantlyEqual = false)`, fingerprint(a) !== fingerprint(b) && !relevantlyEqual(a, b));
  }
  check("fingerprint tem 16 caracteres", fingerprint(a).length === 16);

  console.log("\n[2] syncMerchant de ponta a ponta (download simulado)");
  const store = new InMemoryFeedStore();
  // Banco antes: 1 inalterado, 2 vai mudar de preço, 3 vai sumir do feed.
  await store.applyDiff(MERCHANT.merchantKey, { added: [rec("1", 10), rec("2", 20), rec("3", 30)], updated: [], removedIds: [] });

  const csv = [
    "aw_product_id,product_name,aw_deep_link,search_price,currency,brand_name,category_name,in_stock,product_GTIN,aw_image_url,description",
    "1,Produto 1,https://www.awin1.com/1,10,BRL,Marca,Cat,1,,https://img/1.jpg,descrição longa",
    "2,Produto 2,https://www.awin1.com/2,25,BRL,Marca,Cat,1,,https://img/2.jpg,descrição longa",
    "4,Produto 4,https://www.awin1.com/4,40,BRL,Marca,Cat,1,,https://img/4.jpg,novo",
    "4,Produto 4,https://www.awin1.com/4,40,BRL,Marca,Cat,1,,https://img/4.jpg,duplicado no feed",
  ].join("\n");

  process.env.AWIN_DATAFEED_API_KEY = "chave-de-teste";
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL) => {
    if (String(url).includes("productdata.awin.com")) return new Response(gzipSync(Buffer.from(csv, "utf-8")), { status: 200 });
    return new Response("indisponível", { status: 503 }); // câmbio: não precisa para BRL
  }) as typeof fetch;

  const before = await store.getByMerchant(MERCHANT.merchantKey);
  const normalized1 = before.find((r) => r.externalId === "1")!;
  const res = await new FeedRegistry(store).syncMerchant(MERCHANT);
  globalThis.fetch = realFetch;

  const after = new Map((await store.getByMerchant(MERCHANT.merchantKey)).map((r) => [r.externalId, r]));
  check("sincronizou sem erro", res.ok === true);
  check("1 novo (o 4, mesmo aparecendo 2x no feed)", res.added === 1 && after.has("4"));
  check("1 removido (o 3 sumiu do feed)", res.removed === 1 && !after.has("3"));
  check("total = 3 (contado sem carregar as linhas)", res.total === 3 && after.size === 3);
  check("preço do 2 atualizado para 25", after.get("2")?.priceBRL === 25);
  check("o 1 continua no banco", after.has("1") && normalized1 !== undefined);
  check("só o 2 conta como alterado (o 1 não muda)", res.updated === 1);

  console.log("\n[3] Segunda rodada com o mesmo feed não altera nada");
  globalThis.fetch = (async (url: string | URL) =>
    String(url).includes("productdata.awin.com") ? new Response(gzipSync(Buffer.from(csv, "utf-8")), { status: 200 }) : new Response("", { status: 503 })) as typeof fetch;
  const res2 = await new FeedRegistry(store).syncMerchant(MERCHANT);
  globalThis.fetch = realFetch;
  check("0 novos, 0 alterados, 0 removidos", res2.ok && res2.added === 0 && res2.updated === 0 && res2.removed === 0 && res2.total === 3);

  console.log("\n[4] Parada controlada por tempo (feed maior que uma rodada)");
  const store2 = new InMemoryFeedStore();
  await store2.applyDiff(MERCHANT.merchantKey, { added: [rec("9", 90)], updated: [], removedIds: [] });
  globalThis.fetch = (async (url: string | URL) =>
    String(url).includes("productdata.awin.com") ? new Response(gzipSync(Buffer.from(csv, "utf-8")), { status: 200 }) : new Response("", { status: 503 })) as typeof fetch;
  const partial = await new FeedRegistry(store2).syncMerchant(MERCHANT, 0); // orçamento zero: para na 1ª linha
  globalThis.fetch = realFetch;
  const state = await store2.getMerchantState(MERCHANT.merchantKey);
  check("devolve ok=false com mensagem 'parcial'", partial.ok === false && (partial.error ?? "").startsWith("parcial:"));
  check("não remove nada numa rodada parcial (o 9 continua)", (await store2.getByMerchant(MERCHANT.merchantKey)).some((r) => r.externalId === "9"));
  check("sem backoff: volta para a fila na próxima rodada", state?.nextRetryAt === null && state?.retryCount === 0 && state?.status === "error");

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
