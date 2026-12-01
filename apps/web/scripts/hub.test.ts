/* Testes do Universal Commerce Hub (Sprint 7). */
import { withRetry, CircuitBreaker, RateLimiter, TtlCache } from "../src/engines/connectors/resilience";
import { TokenManager } from "../src/engines/connectors/token-manager";
import { normalizeEbay } from "../src/engines/connectors/normalizers/ebay";
import { CatalogAdapter } from "../src/engines/connectors/catalog-adapter";
import { UniversalAdapter } from "../src/engines/connectors/universal-adapter";
import { specById, PLATFORM_CATALOG } from "../src/engines/connectors/platform-catalog";
import { ConnectorRegistry } from "../src/engines/connectors/registry";
import { MemoryProductRepository } from "../src/engines/product-index/memory-repository";
import type { Product } from "../src/engines/product-index/types";
import type { ProductQuery } from "../src/engines/product-index/repository";
import type { PlatformSpec } from "../src/engines/connectors/universal-connector";

let passed = 0, failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}
const noop = async () => {};

// Adapter de teste READY (auth NONE) com doSearch controlável.
class TestAdapter extends UniversalAdapter {
  constructor(spec: PlatformSpec, private readonly impl: (q: ProductQuery) => Promise<Product[]>, rt = {}) { super(spec, rt); }
  protected async doSearch(q: ProductQuery): Promise<Product[]> { return this.impl(q); }
}
const READY_SPEC: PlatformSpec = { ...specById("openfoodfacts")!, id: "test", label: "Test" };

async function run() {
  console.log("\n[1] Retry com backoff");
  let calls = 0;
  const r = await withRetry(async () => { calls++; if (calls < 3) throw new Error("x"); return "ok"; }, { retries: 3, sleep: noop });
  check("tenta até suceder (3 chamadas)", calls === 3 && r === "ok");
  let c2 = 0;
  try { await withRetry(async () => { c2++; throw new Error("fatal"); }, { retries: 5, retryable: () => false, sleep: noop }); } catch { /* ok */ }
  check("não-retryable para na 1ª", c2 === 1);

  console.log("\n[2] Circuit Breaker");
  let t = 0; const clock = () => t;
  const cb = new CircuitBreaker(2, 1000, clock);
  const boom = () => Promise.reject(new Error("boom"));
  for (let i = 0; i < 2; i++) { try { await cb.exec(boom); } catch { /* */ } }
  check("abre após 2 falhas", cb.state === "open");
  let blocked = false;
  try { await cb.exec(async () => "y"); } catch (e) { blocked = String(e).includes("circuit_open"); }
  check("bloqueia enquanto aberto", blocked);
  t += 1000;
  check("vira half_open após cooldown", cb.state === "half_open");
  await cb.exec(async () => "y");
  check("fecha após sucesso em half_open", cb.state === "closed");

  console.log("\n[3] Rate Limiter (token bucket)");
  let rt = 0; const rclock = () => rt;
  const rl = new RateLimiter(1, 2, rclock);
  check("consome burst (2)", rl.tryRemove() && rl.tryRemove());
  check("bloqueia quando esgota", rl.tryRemove() === false);
  rt += 1000;
  check("reabastece com o tempo", rl.tryRemove() === true);

  console.log("\n[4] TTL Cache");
  let ct = 0; const cclock = () => ct;
  const cache = new TtlCache<number>(1000, cclock);
  cache.set("a", 42);
  check("retorna valor dentro do TTL", cache.get("a") === 42);
  ct += 1000;
  check("expira após o TTL", cache.get("a") === undefined);

  console.log("\n[5] Token Manager (OAuth: expiração + rotação)");
  let tt = 0; const tclock = () => tt;
  let fetchCalls = 0; let lastRefreshSeen: string | undefined;
  const tm = new TokenManager(async (refresh) => {
    fetchCalls++; lastRefreshSeen = refresh;
    return { access_token: "tok" + fetchCalls, expires_in: 3600, refresh_token: "r" + fetchCalls };
  }, "r0", 60_000, tclock);
  const a1 = await tm.getAccessToken();
  check("obtém token", a1 === "tok1" && fetchCalls === 1);
  const a2 = await tm.getAccessToken();
  check("cacheia enquanto válido", a2 === "tok1" && fetchCalls === 1);
  tt += 3600_000; // expira
  const a3 = await tm.getAccessToken();
  check("renova ao expirar", a3 === "tok2" && fetchCalls === 2);
  check("rotaciona refresh_token (usou r1)", lastRefreshSeen === "r1");
  check("status = autenticado", tm.status().authenticated === true);

  console.log("\n[6] Normalização eBay");
  const eb = normalizeEbay({ itemSummaries: [
    { itemId: "1", title: "Camera X", price: { value: "199.90", currency: "USD" }, image: { imageUrl: "http://i/1.jpg" }, itemWebUrl: "https://ebay/1" },
    { itemId: "1", title: "dup" },
    { itemId: "2", title: "Sem preço" },
  ] });
  check("1 produto válido (dedup + descarte sem preço)", eb.length === 1);
  check("id namespaced ebay:", eb[0].id === "ebay:1");
  check("preço vira oferta", eb[0].offers[0].priceBRL === 199.9);
  check("moeda preservada sem inventar conversão", eb[0].offers[0].installments === "moeda: USD");
  check("https forçado", eb[0].imageUrl.startsWith("https:"));

  console.log("\n[6a] Normalização eBay — marca do TÍTULO, nunca do vendedor (Sprint Omega Obj 1)");
  const ebBrand = normalizeEbay({ itemSummaries: [
    { itemId: "b1", title: "Apple iPhone 16 128GB Unlocked", price: { value: "800", currency: "USD" }, seller: { username: "techdeals_99" }, itemWebUrl: "https://ebay/b1" },
    { itemId: "b2", title: "SanDisk SSD PLUS 480GB SATA", price: { value: "40", currency: "USD" }, seller: { username: "megastore" }, itemWebUrl: "https://ebay/b2" },
  ] });
  check("iPhone -> marca Apple (não o vendedor techdeals_99)", ebBrand[0].brand.name === "Apple");
  check("nunca usa o username do vendedor como marca", ebBrand[0].brand.name !== "techdeals_99" && ebBrand[1].brand.name !== "megastore");
  check("SanDisk reconhecida no título", ebBrand[1].brand.name === "Sandisk");
  const ebNoBrand = normalizeEbay({ itemSummaries: [{ itemId: "b3", title: "Generic USB Cable 2m", price: { value: "5", currency: "USD" }, seller: { username: "randomseller" }, itemWebUrl: "https://ebay/b3" }] });
  check("marca desconhecida -> 'eBay', jamais o vendedor", ebNoBrand[0].brand.name === "eBay");

  console.log("\n[6b] Normalização eBay — conversão USD->BRL (cotação real)");
  const ebConverted = normalizeEbay(
    { itemSummaries: [{ itemId: "9", title: "Câmera Y", price: { value: "100", currency: "USD" }, itemWebUrl: "https://ebay/9" }] },
    { usdBrlRate: 5.20 },
  );
  check("com cotação real, priceBRL é convertido (100 USD * 5.20)", ebConverted[0].offers[0].priceBRL === 520);
  check("convertido -> installments não sinaliza moeda estrangeira", ebConverted[0].offers[0].installments === null);
  const ebBrlPassthrough = normalizeEbay({
    itemSummaries: [{ itemId: "10", title: "Item BRL", price: { value: "50", currency: "BRL" }, itemWebUrl: "https://ebay/10" }],
  });
  check("item já em BRL passa direto, sem tentar converter", ebBrlPassthrough[0].offers[0].priceBRL === 50 && ebBrlPassthrough[0].offers[0].installments === null);

  console.log("\n[7] Estado, feature flag e 'nunca inventa'");
  const temu = new CatalogAdapter(specById("temu")!);
  check("Temu = NOT_SUPPORTED", temu.state() === "NOT_SUPPORTED");
  check("NOT_SUPPORTED não busca", (await temu.search({ keywords: ["x"] })).length === 0);
  const amazon = new CatalogAdapter(specById("amazon")!);
  check("Amazon (sem cred) = WAITING_APPROVAL", amazon.state() === "WAITING_APPROVAL");
  const off = new CatalogAdapter(specById("openfoodfacts")!);
  check("Open Food Facts (auth NONE) = READY", off.state() === "READY");
  // Feature flag desliga mesmo READY.
  process.env.FEATURE_TEST = "off";
  const flagged = new TestAdapter(READY_SPEC, async () => []);
  check("flag off -> isConfigured false", flagged.isConfigured() === false);
  delete process.env.FEATURE_TEST;

  console.log("\n[8] Resiliência do search (degrada, nunca lança)");
  const throwing = new TestAdapter(READY_SPEC, async () => { throw new Error("upstream 500"); });
  const res = await throwing.search({ keywords: ["x"] });
  check("erro -> retorna [] (não lança)", Array.isArray(res) && res.length === 0);
  const h = await throwing.health();
  check("health registra lastError", h.lastError != null && h.state === "READY");

  console.log("\n[9] Registry / Hub universal");
  const reg = new ConnectorRegistry(new MemoryProductRepository());
  const hub = reg.hubAdapters();
  check("um adapter por plataforma do catálogo", hub.length === PLATFORM_CATALOG.length);
  check("todo adapter cumpre a interface", hub.every((a) => typeof a.search === "function" && typeof a.getProduct === "function" && typeof a.health === "function" && typeof a.capabilities === "function" && typeof a.state === "function"));
  const report = await reg.healthReport();
  check("health report cobre todos", report.adapters.length === hub.length);
  check("resumo por estado tem WAITING_APPROVAL e WAITING_CREDENTIALS", (report.summary.WAITING_APPROVAL ?? 0) > 0 && (report.summary.WAITING_CREDENTIALS ?? 0) > 0);
  const ebayH = report.adapters.find((a) => a.id === "ebay");
  check("eBay = WAITING_CREDENTIALS", ebayH?.state === "WAITING_CREDENTIALS");
  const offH = report.adapters.find((a) => a.id === "openfoodfacts");
  check("Open Food Facts = READY", offH?.state === "READY");
  // Caminho de busca legado permanece intacto.
  check("registry.status() lista as 9 fontes legadas + 3 oficiais, todas com metadados de fonte", reg.status().length === 12 && reg.status().every((s) => Boolean(s.source)) && reg.active().some((c) => c.id === "seed"));

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error(e); process.exit(1); });
