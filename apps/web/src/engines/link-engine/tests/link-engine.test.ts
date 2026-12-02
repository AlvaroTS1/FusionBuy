/* Testes do Fusion Commerce Link Engine™ (Sprint 13). 100% determinístico. */
import type { LinkProvider, ProviderHealth, LinkCapabilities, ResolvedLink } from "../types";
import { LinkCache } from "../cache";
import { buildTracking } from "../tracking";
import { InMemoryLinkRecorder } from "../health";
import { ProviderRegistry } from "../registry";
import { LinkResolver } from "../resolver";
import { GenericLinkProvider } from "../providers/generic-provider";
import { specById, LINK_PROVIDER_CATALOG } from "../providers/provider-catalog";
import { buildAllProviders } from "../providers";

let passed = 0, failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

/** Provider de teste — comportamento 100% controlável pelo teste. */
class FakeProvider implements LinkProvider {
  readonly id: string;
  calls = 0;
  constructor(
    id: string,
    private readonly domain: string,
    private readonly behavior: "resolve" | "throw" | "hang" | "not-ready" = "resolve",
  ) {
    this.id = id;
  }
  providerName(): string { return this.id; }
  supports(url: string): boolean {
    try { return new URL(url).hostname.includes(this.domain); } catch { return false; }
  }
  capabilities(): LinkCapabilities { return { affiliateLink: true, commission: true, deepLink: false }; }
  health(): ProviderHealth {
    return { id: this.id, label: this.id, state: this.behavior === "not-ready" ? "WAITING_CREDENTIALS" : "READY", enabled: true, configured: this.behavior !== "not-ready", lastLatencyMs: null, lastError: null };
  }
  async resolve(url: string): Promise<ResolvedLink> {
    this.calls++;
    if (this.behavior === "throw") throw new Error("upstream indisponível");
    if (this.behavior === "hang") return new Promise(() => {}); // nunca resolve -> força timeout
    if (this.behavior === "not-ready") {
      return { originalUrl: url, resolvedUrl: url, provider: this.id, affiliate: false, tracking: null, timestamp: new Date().toISOString(), status: "fallback", reason: "waiting_credentials", latencyMs: 0 };
    }
    return { originalUrl: url, resolvedUrl: `${url}?aff=${this.id}`, provider: this.id, affiliate: true, tracking: buildTracking(this.id), timestamp: new Date().toISOString(), status: "resolved", latencyMs: 0 };
  }
}

/** Sinal de timeout instantâneo (determinístico — nunca espera tempo real). */
function instantTimeoutSignal(): Promise<never> {
  return Promise.reject(new Error("timeout"));
}
const neverFires = () => new Promise<never>(() => {}); // usado quando NÃO se quer que o timeout dispare

async function run() {
  console.log("\n[1] LinkCache — TTL, hit/miss, expiração (clock injetável)");
  let t = 0;
  const cache = new LinkCache(1000, () => t);
  const link: ResolvedLink = { originalUrl: "https://x", resolvedUrl: "https://x", provider: "p", affiliate: false, tracking: null, timestamp: "now", status: "resolved", latencyMs: 1 };
  cache.set("k", link);
  check("hit dentro do TTL", cache.get("k") === link);
  check("stats conta hit", cache.stats().hits === 1);
  t += 1000;
  check("expira após o TTL", cache.get("k") === undefined);
  check("stats conta miss", cache.stats().misses >= 1);

  console.log("\n[2] tracking.ts — geração determinística (id injetável)");
  const tr = buildTracking("awin", "sub1", () => "fixed-id");
  check("clickId vem do gerador injetado", tr.clickId === "fixed-id");
  check("provider e subId preservados", tr.provider === "awin" && tr.subId === "sub1");

  console.log("\n[3] Registry — encontra por domínio, ignora domínio desconhecido");
  const fakeA = new FakeProvider("shopA", "shop-a.com");
  const fakeB = new FakeProvider("shopB", "shop-b.com");
  const registry = new ProviderRegistry([fakeA, fakeB]);
  check("encontra o provider correto", registry.findFor("https://shop-b.com/produto/1")?.id === "shopB");
  check("domínio desconhecido -> null (nunca lança)", registry.findFor("https://loja-nunca-vista.test/x") === null);
  check("health() retorna 1 por provider", registry.health().length === 2);

  console.log("\n[4] Resolver — provider inexistente / domínio desconhecido -> fallback p/ URL original");
  const rec1 = new InMemoryLinkRecorder();
  const resolver1 = new LinkResolver(new ProviderRegistry([fakeA]), rec1);
  const r1 = await resolver1.resolve("https://loja-desconhecida.test/produto/9");
  check("status = fallback", r1.status === "fallback");
  check("resolvedUrl = originalUrl (nunca bloqueia)", r1.resolvedUrl === r1.originalUrl);
  check("reason = no_provider", r1.reason === "no_provider");
  check("affiliate = false", r1.affiliate === false);
  check("evento FallbackOriginal registrado", rec1.stats().fallbackOriginal >= 1);

  console.log("\n[5] Resolver — com provider, SEM credencial (not-ready) -> fallback, nunca lança");
  const notReady = new FakeProvider("meli", "meli-test.com", "not-ready");
  const r2 = await new LinkResolver(new ProviderRegistry([notReady]), new InMemoryLinkRecorder()).resolve("https://meli-test.com/p/1");
  check("status = fallback (sem credencial)", r2.status === "fallback");
  check("affiliate = false", r2.affiliate === false);
  check("resolvedUrl preserva a URL original", r2.resolvedUrl === "https://meli-test.com/p/1");

  console.log("\n[6] Resolver — COM credencial -> resolve como afiliado, com tracking");
  const ready = new FakeProvider("meli2", "meli-ready.com", "resolve");
  const r3 = await new LinkResolver(new ProviderRegistry([ready]), new InMemoryLinkRecorder()).resolve("https://meli-ready.com/p/1");
  check("status = resolved", r3.status === "resolved");
  check("affiliate = true", r3.affiliate === true);
  check("tracking presente", r3.tracking !== null && r3.tracking!.clickId.length > 0);
  check("resolvedUrl != original (foi transformada)", r3.resolvedUrl !== r3.originalUrl);
  check("latencyMs é número >= 0", typeof r3.latencyMs === "number" && r3.latencyMs >= 0);

  console.log("\n[7] Resolver — cache evita nova resolução (URLs repetidas)");
  const cachedProvider = new FakeProvider("cacheP", "cache-test.com", "resolve");
  const cacheRecorder = new InMemoryLinkRecorder();
  const cacheResolver = new LinkResolver(new ProviderRegistry([cachedProvider]), cacheRecorder);
  const url = "https://cache-test.com/p/1";
  await cacheResolver.resolve(url);
  await cacheResolver.resolve(url);
  await cacheResolver.resolve(url);
  check("provider chamado 1 única vez (cache funcionando)", cachedProvider.calls === 1);
  check("3 resoluções contadas só 1x (cache impede recontagem)", cacheRecorder.stats().resolved === 1);

  console.log("\n[8] Resolver — TTL do cache expira e permite nova resolução");
  let tt = 0;
  const ttlProvider = new FakeProvider("ttlP", "ttl-test.com", "resolve");
  const ttlResolver = new LinkResolver(new ProviderRegistry([ttlProvider]), new InMemoryLinkRecorder(), { now: () => tt, cacheTtlMs: 500 });
  await ttlResolver.resolve("https://ttl-test.com/p/1");
  tt += 600; // além do TTL
  await ttlResolver.resolve("https://ttl-test.com/p/1");
  check("após TTL expirar, provider é chamado de novo", ttlProvider.calls === 2);

  console.log("\n[9] Resolver — provider lança erro (offline) -> fallback, nunca propaga exceção");
  const throwing = new FakeProvider("boom", "boom-test.com", "throw");
  const errRecorder = new InMemoryLinkRecorder();
  const r4 = await new LinkResolver(new ProviderRegistry([throwing]), errRecorder).resolve("https://boom-test.com/p/1");
  check("não lança — resolve() sempre retorna", r4 !== undefined);
  check("status = fallback (erro tratado)", r4.status === "fallback");
  check("reason = provider_error", r4.reason === "provider_error");
  check("evento ProviderUnavailable registrado", errRecorder.stats().providerUnavailable === 1);

  console.log("\n[10] Resolver — timeout (determinístico, sem esperar tempo real)");
  const hanging = new FakeProvider("slow", "slow-test.com", "hang");
  const timeoutResolver = new LinkResolver(new ProviderRegistry([hanging]), new InMemoryLinkRecorder(), { timeoutSignal: instantTimeoutSignal });
  const r5 = await timeoutResolver.resolve("https://slow-test.com/p/1");
  check("timeout -> status fallback (nunca trava)", r5.status === "fallback");
  check("reason = timeout", r5.reason === "timeout");
  check("resolvedUrl = original mesmo em timeout", r5.resolvedUrl === "https://slow-test.com/p/1");

  console.log("\n[11] Resolver — sem timeout quando o provider responde a tempo");
  const fastResolver = new LinkResolver(new ProviderRegistry([ready]), new InMemoryLinkRecorder(), { timeoutSignal: neverFires });
  const r6 = await fastResolver.resolve("https://meli-ready.com/p/2");
  check("resolve normalmente quando não há timeout", r6.status === "resolved");

  console.log("\n[12] Resolver — URLs inválidas (nunca lança, sempre fallback)");
  const invalidResolver = new LinkResolver(new ProviderRegistry([ready]), new InMemoryLinkRecorder());
  const bad1 = await invalidResolver.resolve("isso nao e uma url");
  const bad2 = await invalidResolver.resolve("");
  const bad3 = await invalidResolver.resolve("   ");
  check("string aleatória -> fallback invalid_url", bad1.status === "fallback" && bad1.reason === "invalid_url");
  check("string vazia -> fallback invalid_url", bad2.status === "fallback" && bad2.reason === "invalid_url");
  check("espaços -> fallback invalid_url", bad3.status === "fallback" && bad3.reason === "invalid_url");

  console.log("\n[13] Analytics — estatísticas por provider (latência média)");
  const statsRecorder = new InMemoryLinkRecorder();
  statsRecorder.record({ type: "ProviderLatency", provider: "x", latencyMs: 10 });
  statsRecorder.record({ type: "ProviderLatency", provider: "x", latencyMs: 30 });
  check("avgLatencyMs por provider calculado corretamente", statsRecorder.stats().byProvider["x"].avgLatencyMs === 20);
  check("count por provider correto", statsRecorder.stats().byProvider["x"].count === 2);

  console.log("\n[14] GenericLinkProvider — sem credencial (catálogo real) nunca vira afiliado");
  const meliSpec = specById("mercadolivre")!;
  delete process.env.MELI_LINK_AFFILIATE_TAG;
  const meliProvider = new GenericLinkProvider(meliSpec);
  check("estado = WAITING_APPROVAL sem env (programa exige aprovação)", meliProvider.health().state === "WAITING_APPROVAL");
  const meliResolved = await meliProvider.resolve("https://www.mercadolivre.com.br/produto/1");
  check("sem credencial -> fallback (nunca bloqueia)", meliResolved.status === "fallback" && meliResolved.affiliate === false);

  console.log("\n[15] GenericLinkProvider — COM credencial (query-param) gera URL correta");
  process.env.MELI_LINK_AFFILIATE_TAG = "fusiontag123";
  process.env.MELI_LINK_AFFILIATE_TOOL = "12345678";
  const meliUnverified = new GenericLinkProvider(meliSpec);
  check("com etiqueta mas SEM comissão comprovada -> WAITING_APPROVAL", meliUnverified.health().state === "WAITING_APPROVAL");
  const meliNo = await meliUnverified.resolve("https://www.mercadolivre.com.br/produto/1");
  check("sem comprovação -> link original, affiliate=false, sem matt_word", meliNo.affiliate === false && !meliNo.resolvedUrl.includes("matt_word"));
  process.env.MELI_AFFILIATE_VERIFIED = "true";
  const meliReady = new GenericLinkProvider(meliSpec);
  check("estado = READY com etiqueta + comprovação", meliReady.health().state === "READY");
  const meliOk = await meliReady.resolve("https://www.mercadolivre.com.br/produto/1");
  check("resolved com afiliado", meliOk.status === "resolved" && meliOk.affiliate === true);
  check("parâmetros matt_word e matt_tool anexados", meliOk.resolvedUrl.includes("matt_word=fusiontag123") && meliOk.resolvedUrl.includes("matt_tool=12345678"));
  check("domínio do produto preservado (query-param, não redirect)", meliOk.resolvedUrl.startsWith("https://www.mercadolivre.com.br/produto/1"));
  delete process.env.MELI_LINK_AFFILIATE_TAG;
  delete process.env.MELI_LINK_AFFILIATE_TOOL;
  delete process.env.MELI_AFFILIATE_VERIFIED;

  console.log("\n[16] GenericLinkProvider — redirect-wrap (Awin) exige domínio configurado via env");
  const awinSpec = specById("awin")!;
  const awinProvider = new GenericLinkProvider(awinSpec);
  check("sem AWIN_MERCHANT_DOMAINS -> não suporta nenhuma url", awinProvider.supports("https://nike.com/tenis") === false);
  process.env.AWIN_MERCHANT_DOMAINS = "nike.com,centauro.com.br";
  const awinConfigured = new GenericLinkProvider(awinSpec);
  check("com domínios configurados -> suporta nike.com", awinConfigured.supports("https://nike.com/tenis") === true);
  check("não suporta domínio fora da lista", awinConfigured.supports("https://amazon.com/x") === false);
  process.env.AWIN_AFFILIATE_ID = "AFF1";
  process.env.AWIN_MERCHANT_ID = "MID9";
  const awinReady = new GenericLinkProvider(awinSpec);
  const awinResolved = await awinReady.resolve("https://nike.com/tenis/123");
  check("redirect-wrap aponta para o domínio da rede", awinResolved.resolvedUrl.startsWith("https://www.awin1.com/cread.php"));
  check("url original embutida como parâmetro", decodeURIComponent(awinResolved.resolvedUrl).includes("https://nike.com/tenis/123"));
  check("affid e mid presentes", awinResolved.resolvedUrl.includes("affid=AFF1") && awinResolved.resolvedUrl.includes("mid=MID9"));
  delete process.env.AWIN_MERCHANT_DOMAINS;
  delete process.env.AWIN_AFFILIATE_ID;
  delete process.env.AWIN_MERCHANT_ID;

  console.log("\n[17] GenericLinkProvider — flag individual (LINKENGINE_<ID>=off) desativa mesmo com credencial");
  process.env.MELI_LINK_AFFILIATE_TAG = "fusiontag123";
  process.env.LINKENGINE_MERCADOLIVRE = "off";
  const meliDisabled = new GenericLinkProvider(meliSpec);
  check("estado = DISABLED mesmo com credencial", meliDisabled.health().state === "DISABLED");
  const meliDisabledResult = await meliDisabled.resolve("https://www.mercadolivre.com.br/produto/1");
  check("desativado -> fallback (nunca afiliado)", meliDisabledResult.affiliate === false);
  delete process.env.MELI_LINK_AFFILIATE_TAG;
  delete process.env.LINKENGINE_MERCADOLIVRE;

  console.log("\n[18] Catálogo — 19 provedores preparados, todos sem credencial no código");
  check("19 provedores no catálogo (5 marketplaces + 5 digitais + 9 redes)", LINK_PROVIDER_CATALOG.length === 19);
  check("nenhuma entrada de credenciais contém valor (só nomes de env)", LINK_PROVIDER_CATALOG.every((s) => s.credentials.every((c) => /^[A-Z0-9_]+$/.test(c))));
  const allProviders = buildAllProviders();
  check("registry populado por padrão com os 19", allProviders.length === 19);
  check("todos inertes por padrão (sem nenhuma env configurada)", allProviders.every((p) => p.health().state !== "READY"));

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error(e); process.exit(1); });
