/* Testes do PurchaseLinkService (Sprint 14) — integração do Link Engine ao fluxo de compra. */
import { resolvePurchaseUrl, resolvePurchaseUrls } from "../src/services/purchase-link-service";
import { LinkResolver } from "../src/engines/link-engine/resolver";
import { ProviderRegistry } from "../src/engines/link-engine/registry";
import { InMemoryLinkRecorder } from "../src/engines/link-engine/health";
import type { LinkProvider, ProviderHealth, LinkCapabilities, ResolvedLink } from "../src/engines/link-engine/types";
import type { Product } from "../src/engines/product-index/types";

let passed = 0, failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

class FakeProvider implements LinkProvider {
  readonly id: string;
  calls = 0;
  constructor(id: string, private readonly domain: string, private readonly behavior: "resolve" | "throw" | "hang" | "not-ready" = "resolve") {
    this.id = id;
  }
  providerName(): string { return this.id; }
  supports(url: string): boolean { try { return new URL(url).hostname.includes(this.domain); } catch { return false; } }
  capabilities(): LinkCapabilities { return { affiliateLink: true, commission: true, deepLink: false }; }
  health(): ProviderHealth {
    return { id: this.id, label: this.id, state: this.behavior === "not-ready" ? "WAITING_CREDENTIALS" : "READY", enabled: true, configured: this.behavior !== "not-ready", lastLatencyMs: null, lastError: null };
  }
  async resolve(url: string): Promise<ResolvedLink> {
    this.calls++;
    if (this.behavior === "throw") throw new Error("upstream indisponível");
    if (this.behavior === "hang") return new Promise(() => {}); // nunca resolve
    if (this.behavior === "not-ready") {
      return { originalUrl: url, resolvedUrl: url, provider: this.id, affiliate: false, tracking: null, timestamp: new Date().toISOString(), status: "fallback", reason: "waiting_credentials", latencyMs: 0 };
    }
    return { originalUrl: url, resolvedUrl: `${url}?aff=${this.id}`, provider: this.id, affiliate: true, tracking: { clickId: "c1", provider: this.id }, timestamp: new Date().toISOString(), status: "resolved", latencyMs: 0 };
  }
}

function product(id: string, url: string): Product {
  return {
    id, title: `Produto ${id}`, description: "",
    brand: { id: "b", name: "Marca", slug: "b" },
    category: { id: "c", name: "Categoria", slug: "c" },
    imageUrl: "https://x/i.png", attributes: {}, rating: 4, ratingCount: 10, popularity: 10,
    offers: [{ id: `${id}-o`, store: "Loja", connector: "seed", priceBRL: 100, url, inStock: true, freeShipping: false, installments: null }],
  };
}

async function run() {
  console.log("\n[1] Compra normal — nenhum provider casa com o domínio -> URL original");
  const noProviderResolver = new LinkResolver(new ProviderRegistry([new FakeProvider("x", "outro-dominio.com")]), new InMemoryLinkRecorder());
  const p1 = product("p1", "https://loja-generica.test/produto/1");
  const url1 = await resolvePurchaseUrl(p1, noProviderResolver);
  check("devolve a URL original (sem provider)", url1 === "https://loja-generica.test/produto/1");

  console.log("\n[2] Compra afiliada — provider configurado -> URL resolvida (afiliada)");
  const affProvider = new FakeProvider("shopx", "loja-afiliada.test", "resolve");
  const affResolver = new LinkResolver(new ProviderRegistry([affProvider]), new InMemoryLinkRecorder());
  const p2 = product("p2", "https://loja-afiliada.test/produto/2");
  const url2 = await resolvePurchaseUrl(p2, affResolver);
  check("devolve a URL afiliada (diferente da original)", url2 === "https://loja-afiliada.test/produto/2?aff=shopx");
  check("nunca expõe qual provider resolveu (retorno é só string)", typeof url2 === "string");

  console.log("\n[3] Sem credenciais — provider existe mas não está pronto -> URL original");
  const notReadyProvider = new FakeProvider("shopy", "loja-sem-credencial.test", "not-ready");
  const notReadyResolver = new LinkResolver(new ProviderRegistry([notReadyProvider]), new InMemoryLinkRecorder());
  const p3 = product("p3", "https://loja-sem-credencial.test/produto/3");
  const url3 = await resolvePurchaseUrl(p3, notReadyResolver);
  check("fallback para URL original (sem credencial)", url3 === "https://loja-sem-credencial.test/produto/3");

  console.log("\n[4] Provider indisponível (lança erro) — nunca propaga exceção, cai na URL original");
  const throwingProvider = new FakeProvider("shopz", "loja-instavel.test", "throw");
  const throwingResolver = new LinkResolver(new ProviderRegistry([throwingProvider]), new InMemoryLinkRecorder());
  const p4 = product("p4", "https://loja-instavel.test/produto/4");
  let threw = false;
  let url4: string | null = null;
  try { url4 = await resolvePurchaseUrl(p4, throwingResolver); } catch { threw = true; }
  check("nunca lança exceção", threw === false);
  check("fallback para URL original em erro", url4 === "https://loja-instavel.test/produto/4");

  console.log("\n[5] Cache — nunca resolve duas vezes a mesma URL");
  const cacheProvider = new FakeProvider("cachep", "loja-cache.test", "resolve");
  const cacheResolver = new LinkResolver(new ProviderRegistry([cacheProvider]), new InMemoryLinkRecorder());
  const p5 = product("p5", "https://loja-cache.test/produto/5");
  await resolvePurchaseUrl(p5, cacheResolver);
  await resolvePurchaseUrl(p5, cacheResolver);
  await resolvePurchaseUrl(p5, cacheResolver);
  check("provider chamado apenas 1 vez (cache reaproveitado)", cacheProvider.calls === 1);

  console.log("\n[6] Timeout — resolução muito lenta ultrapassa o teto do serviço -> fallback automático");
  const hangingProvider = new FakeProvider("slow", "loja-lenta.test", "hang");
  // timeoutMs alto no resolver (não deve ser ele a disparar) — o teto de 150ms é do PurchaseLinkService.
  const slowResolver = new LinkResolver(new ProviderRegistry([hangingProvider]), new InMemoryLinkRecorder(), { timeoutMs: 60_000 });
  const p6 = product("p6", "https://loja-lenta.test/produto/6");
  const startedAt = Date.now();
  const url6 = await resolvePurchaseUrl(p6, slowResolver);
  const elapsed = Date.now() - startedAt;
  check("cai na URL original quando excede 150ms", url6 === "https://loja-lenta.test/produto/6");
  check("respeita o teto (não trava indefinidamente)", elapsed < 1000);

  console.log("\n[7] Analytics — usa os eventos já existentes do Link Engine (nenhum evento novo)");
  const analyticsRecorder = new InMemoryLinkRecorder();
  const analyticsProvider = new FakeProvider("shopa", "loja-analytics.test", "resolve");
  const analyticsResolver = new LinkResolver(new ProviderRegistry([analyticsProvider]), analyticsRecorder);
  const p7 = product("p7", "https://loja-analytics.test/produto/7");
  await resolvePurchaseUrl(p7, analyticsResolver);
  const stats = analyticsRecorder.stats();
  check("LinkResolved registrado", stats.resolved === 1);
  check("AffiliateResolved registrado", stats.affiliateResolved === 1);
  check("nenhum fallback nesse caso de sucesso", stats.fallbackOriginal === 0);

  console.log("\n[8] Analytics — FallbackOriginal e ProviderUnavailable ao usar provider indisponível");
  const errRecorder = new InMemoryLinkRecorder();
  const errProvider = new FakeProvider("shoperr", "loja-erro-analytics.test", "throw");
  const errResolver = new LinkResolver(new ProviderRegistry([errProvider]), errRecorder);
  await resolvePurchaseUrl(product("p8", "https://loja-erro-analytics.test/produto/8"), errResolver);
  check("ProviderUnavailable registrado", errRecorder.stats().providerUnavailable === 1);

  console.log("\n[9] Resolução em lote — preserva ordem, cada item cai no caminho certo");
  const batchRecorder = new InMemoryLinkRecorder();
  const batchOk = new FakeProvider("batchok", "loja-batch-ok.test", "resolve");
  const batchFail = new FakeProvider("batchfail", "loja-batch-fail.test", "throw");
  const batchResolver = new LinkResolver(new ProviderRegistry([batchOk, batchFail]), batchRecorder);
  const batch = await resolvePurchaseUrls(
    [product("b1", "https://loja-batch-ok.test/x"), product("b2", "https://loja-batch-fail.test/y"), product("b3", "https://sem-provider.test/z")],
    batchResolver,
  );
  check("item 1 resolvido (afiliado)", batch[0] === "https://loja-batch-ok.test/x?aff=batchok");
  check("item 2 fallback (provider lança erro)", batch[1] === "https://loja-batch-fail.test/y");
  check("item 3 fallback (sem provider)", batch[2] === "https://sem-provider.test/z");

  console.log("\n[10] Produto sem oferta -> não lança, devolve null");
  const noOfferProduct: Product = { ...product("p9", "https://x"), offers: [] };
  const url9 = await resolvePurchaseUrl(noOfferProduct, new LinkResolver());
  check("sem oferta -> null (nunca lança)", url9 === null);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error(e); process.exit(1); });
