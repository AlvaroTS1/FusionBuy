/* Testes do adapter Awin (Sprint 15/16) — parser, normalizer, client, connector, link provider, segurança. */
import { parseAwinFeedJsonl } from "../src/engines/connectors/awin/feed-parser";
import { normalizeAwinProduct, normalizeAwinFeed, parseAwinPrice, parseAwinCurrency } from "../src/engines/connectors/awin/normalizer";
import { AwinApiClient, redactEndpoint, classifyError } from "../src/engines/connectors/awin/client";
import { AwinConnector } from "../src/engines/connectors/awin/awin-connector";
import { AwinLinkProvider } from "../src/engines/connectors/awin/awin-link-provider";
import type { AwinHttp } from "../src/engines/connectors/awin/http";
import type { AwinProgramme, AwinFeedProduct } from "../src/engines/connectors/awin/types";
import { ConnectorHttpError, ConnectorAuthError, ConnectorTimeoutError } from "../src/engines/connectors/http";

let passed = 0, failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function programme(id: number, name: string, domains: string[] = []): AwinProgramme {
  return { id, name, status: "joined", validDomains: domains.map((domain) => ({ domain })) };
}

function feedItem(over: Partial<AwinFeedProduct> = {}): AwinFeedProduct {
  return { id: "P1", title: "Tênis X", link: "https://loja.example/produto/1", price: "199.90 BRL", ...over };
}

/** AwinHttp mockado — controla getJson/postJson/getText por padrão de URL. */
function mockHttp(handlers: { programmes?: AwinProgramme[]; feeds?: Record<number, string | "404">; deepLink?: { url: string } | null }): AwinHttp {
  return {
    async getJson<T>(url: string): Promise<T> {
      if (url.includes("/programmes")) return (handlers.programmes ?? []) as unknown as T;
      throw new ConnectorHttpError(500, url);
    },
    async postJson<T>(url: string): Promise<T> {
      if (url.includes("/linkbuilder/generate")) {
        if (handlers.deepLink === null) throw new ConnectorHttpError(500, url);
        return (handlers.deepLink ?? { url: "https://www.awin1.com/cread.php?p=x" }) as unknown as T;
      }
      throw new ConnectorHttpError(404, url);
    },
    async getText(url: string): Promise<string> {
      const match = url.match(/awinfeeds\/download\/(\d+)-retail/);
      const advertiserId = match ? Number(match[1]) : -1;
      const feed = handlers.feeds?.[advertiserId];
      if (feed === "404" || feed === undefined) throw new ConnectorHttpError(404, url);
      return feed;
    },
  };
}

async function run() {
  process.env.AWIN_OAUTH_TOKEN = "test-token-0000000000000000";
  process.env.AWIN_PUBLISHER_ID = "999";

  console.log("\n[1] Feed Parser — JSONL real, linhas malformadas descartadas");
  const jsonl = [
    JSON.stringify({ id: "1", title: "A", link: "https://x/1" }),
    "linha quebrada nao e json",
    JSON.stringify({ id: "2", title: "B", link: "https://x/2" }),
    JSON.stringify({ semTitulo: true }), // sem id/title/link -> descartado
    "",
  ].join("\n");
  const parsed = parseAwinFeedJsonl(jsonl);
  check("parseia as 2 linhas válidas", parsed.length === 2);
  check("descarta linha malformada sem lançar", parsed.every((p) => p.id && p.title && p.link));

  console.log("\n[2] Normalizer — parseAwinPrice");
  check("'199.90 BRL' -> 199.9", parseAwinPrice("199.90 BRL") === 199.9);
  check("preço ausente -> null", parseAwinPrice(undefined) === null);
  check("preço inválido -> null", parseAwinPrice("grátis") === null);

  console.log("\n[3] Normalizer — normalizeAwinProduct (nunca inventa dado)");
  const prog = programme(42, "Loja Exemplo", ["loja.example"]);
  const p1 = normalizeAwinProduct(feedItem(), prog);
  check("produto válido normalizado", p1 !== null);
  check("id namespaced awin:{programme}:{item}", p1!.id === "awin:42:P1");
  check("loja = nome do programme", p1!.offers[0].store === "Loja Exemplo");
  check("preço convertido corretamente", p1!.offers[0].priceBRL === 199.9);
  check("rating/ratingCount/popularity = 0 (Awin não fornece)", p1!.rating === 0 && p1!.ratingCount === 0 && p1!.popularity === 0);
  check("URL do produto é a crua do merchant (Link Engine resolve depois)", p1!.offers[0].url === "https://loja.example/produto/1");

  const semPreco = normalizeAwinProduct(feedItem({ price: undefined, sale_price: undefined }), prog);
  check("sem preço válido -> descarta (retorna null)", semPreco === null);
  const semLink = normalizeAwinProduct(feedItem({ link: "" }), prog);
  check("sem link -> descarta", semLink === null);

  console.log("\n[4] Normalizer — normalizeAwinFeed dedup");
  const feed = normalizeAwinFeed([feedItem({ id: "1" }), feedItem({ id: "1" }), feedItem({ id: "2" })], prog);
  check("dedup por id (2 produtos únicos)", feed.length === 2);

  console.log("\n[4b] Normalizer — moeda (parseAwinCurrency + conversão real quando não-BRL)");
  check("'199.90 BRL' -> 'BRL'", parseAwinCurrency("199.90 BRL") === "BRL");
  check("'49.90 USD' -> 'USD'", parseAwinCurrency("49.90 USD") === "USD");
  check("sem moeda no texto -> null", parseAwinCurrency("199.90") === null);
  const usdItem = feedItem({ id: "USD1", price: "50.00 USD" });
  const usdSemTaxa = normalizeAwinProduct(usdItem, prog);
  check("USD sem cotação disponível mantém valor original (nunca inventa taxa)", usdSemTaxa!.offers[0].priceBRL === 50);
  check("USD sem conversão sinaliza a moeda (nunca inventa)", usdSemTaxa!.offers[0].installments === "moeda: USD");
  const usdComTaxa = normalizeAwinProduct(usdItem, prog, { usdBrlRate: 5.0 });
  check("USD com cotação real converte (50 * 5.0)", usdComTaxa!.offers[0].priceBRL === 250);
  check("convertido -> installments não sinaliza moeda estrangeira", usdComTaxa!.offers[0].installments === null);
  const brlComTaxaIgnorada = normalizeAwinProduct(feedItem(), prog, { usdBrlRate: 5.0 });
  check("item já BRL ignora a taxa (passa direto)", brlComTaxaIgnorada!.offers[0].priceBRL === 199.9);

  console.log("\n[5] AwinApiClient — listJoinedProgrammes + cache");
  const http1 = mockHttp({ programmes: [programme(1, "M1"), programme(2, "M2")] });
  const client1 = new AwinApiClient(http1);
  const programmes = await client1.listJoinedProgrammes();
  check("retorna os programmes reais", programmes.length === 2 && programmes[0].name === "M1");
  let calls = 0;
  const countingHttp: AwinHttp = {
    ...http1,
    getJson: async <T>(url: string, token: string, timeoutMs?: number): Promise<T> => {
      calls++;
      return http1.getJson<T>(url, token, timeoutMs);
    },
  };
  const client1b = new AwinApiClient(countingHttp);
  await client1b.listJoinedProgrammes();
  await client1b.listJoinedProgrammes();
  check("cache evita nova chamada (1 única requisição)", calls === 1);

  console.log("\n[6] AwinApiClient — downloadFeed: sucesso e 404 (merchant sem feed, não é erro)");
  const feedJsonl = [feedItem({ id: "a" }), feedItem({ id: "b" })].map((i) => JSON.stringify(i)).join("\n");
  const http2 = mockHttp({ feeds: { 1: feedJsonl, 2: "404" } });
  const client2 = new AwinApiClient(http2);
  const r1 = await client2.downloadFeed(programme(1, "Tem Feed"));
  check("feed disponível: available=true, produtos parseados", r1.available === true && r1.products.length === 2);
  const r2 = await client2.downloadFeed(programme(2, "Sem Feed"));
  check("404 -> available=false, nunca lança", r2.available === false && r2.products.length === 0);

  console.log("\n[7] AwinApiClient — generateDeepLink (sucesso e falha)");
  const http3 = mockHttp({ deepLink: { url: "https://www.awin1.com/cread.php?awinmid=1&p=abc" } });
  const client3 = new AwinApiClient(http3);
  const link = await client3.generateDeepLink(1, "https://loja.example/produto/1");
  check("gera o deep link real via Link Builder", link?.url === "https://www.awin1.com/cread.php?awinmid=1&p=abc");
  const http4 = mockHttp({ deepLink: null });
  const client4 = new AwinApiClient(http4);
  const linkFail = await client4.generateDeepLink(1, "https://loja.example/produto/1");
  check("falha no link builder -> null (nunca lança)", linkFail === null);

  console.log("\n[8] AwinConnector — sem credenciais nunca busca");
  delete process.env.AWIN_OAUTH_TOKEN;
  const connNoCred = new AwinConnector(new AwinApiClient(mockHttp({ programmes: [programme(1, "X")] })));
  check("isConfigured=false sem credencial", connNoCred.isConfigured() === false);
  const resNoCred = await connNoCred.search({ keywords: ["tenis"] });
  check("search retorna [] sem credencial", resNoCred.length === 0);
  process.env.AWIN_OAUTH_TOKEN = "test-token-0000000000000000";

  console.log("\n[9] AwinConnector — busca real (com credenciais), filtros de preço e marca");
  const httpSearch = mockHttp({
    programmes: [programme(7, "Loja Tenis", ["tenis-shop.example"])],
    feeds: { 7: [
      JSON.stringify({ id: "t1", title: "Tênis Nike Corrida", brand: "Nike", link: "https://tenis-shop.example/1", price: "299.90 BRL" }),
      JSON.stringify({ id: "t2", title: "Tênis Adidas Corrida", brand: "Adidas", link: "https://tenis-shop.example/2", price: "899.90 BRL" }),
    ].join("\n") },
  });
  const conn = new AwinConnector(new AwinApiClient(httpSearch));
  const all = await conn.search({ keywords: ["tenis", "corrida"] });
  check("encontra os 2 produtos normalizados", all.length === 2);
  const cheap = await conn.search({ keywords: ["tenis"], priceMax: 500 });
  check("respeita priceMax (só o Nike, 299.90)", cheap.length === 1 && cheap[0].brand.name === "Nike");
  const byBrand = await conn.search({ keywords: [], brand: "Adidas" });
  check("respeita filtro de marca", byBrand.length === 1 && byBrand[0].brand.name === "Adidas");

  console.log("\n[9b] AwinConnector — com o Feed Engine ativo, a busca não baixa feeds");
  let downloadCalls = 0;
  const httpCounting = mockHttp({ programmes: [programme(8, "Loja Y", ["y.example"])], feeds: { 8: JSON.stringify({ id: "y1", title: "Tênis Y", link: "https://y.example/1", price: "10 BRL" }) } });
  const feedOnHttp = { ...httpCounting, getText: async (url: string, token: string) => { downloadCalls++; return httpCounting.getText(url, token); } };
  process.env.AWIN_DATAFEED_API_KEY = "feed-key-teste";
  const connWithFeed = new AwinConnector(new AwinApiClient(feedOnHttp as typeof httpCounting));
  const resWithFeed = await connWithFeed.search({ keywords: ["tenis"] });
  delete process.env.AWIN_DATAFEED_API_KEY;
  check("retorna [] (catálogo vem do banco via awin-feed)", resWithFeed.length === 0);
  check("nenhum download de feed durante a busca", downloadCalls === 0);

  console.log("\n[10] AwinConnector — health() real");
  const health = await conn.health();
  check("state = READY (programme joined + feed ativo)", health.state === "READY");
  check("merchantsFound/programmesApproved corretos", health.merchantsFound === 1 && health.programmesApproved === 1);
  check("feedsActive = 1", health.feedsActive === 1);
  check("productsIndexed = 2", health.productsIndexed === 2);

  console.log("\n[11] AwinConnector — health() sem programmes aprovados -> WAITING_APPROVAL");
  const connNoProg = new AwinConnector(new AwinApiClient(mockHttp({ programmes: [] })));
  await connNoProg.search({ keywords: ["x"] });
  const healthNoProg = await connNoProg.health();
  check("sem programme aprovado -> WAITING_APPROVAL", healthNoProg.state === "WAITING_APPROVAL");

  console.log("\n[12] AwinLinkProvider — supports()/resolve() com domínio real descoberto");
  const linkClient = new AwinApiClient(mockHttp({
    programmes: [programme(55, "Loja Afiliada", ["afiliada.example"])],
    deepLink: { url: "https://www.awin1.com/cread.php?awinmid=55&p=real" },
  }));
  const linkProvider = new AwinLinkProvider(linkClient);
  await linkProvider.warmup();
  check("supports() reconhece domínio descoberto via /programmes", linkProvider.supports("https://afiliada.example/produto/9") === true);
  check("supports() rejeita domínio não descoberto", linkProvider.supports("https://outra-loja.example/x") === false);
  const resolved = await linkProvider.resolve("https://afiliada.example/produto/9");
  check("resolve() usa a Link Builder API real (não cread.php manual)", resolved.resolvedUrl === "https://www.awin1.com/cread.php?awinmid=55&p=real");
  check("affiliate = true, status = resolved", resolved.affiliate === true && resolved.status === "resolved");
  check("tracking presente", resolved.tracking !== null);

  console.log("\n[13] AwinLinkProvider — sem domínio conhecido -> fallback (URL original, nunca lança)");
  const fallbackResult = await linkProvider.resolve("https://dominio-desconhecido.example/x");
  check("fallback para URL original", fallbackResult.resolvedUrl === "https://dominio-desconhecido.example/x");
  check("affiliate = false no fallback", fallbackResult.affiliate === false);

  console.log("\n[14] AwinLinkProvider — sem credenciais -> WAITING_CREDENTIALS, nunca afiliado");
  delete process.env.AWIN_OAUTH_TOKEN;
  const providerNoCred = new AwinLinkProvider(new AwinApiClient(mockHttp({ programmes: [programme(1, "X", ["x.example"])] })));
  check("health = WAITING_CREDENTIALS", providerNoCred.health().state === "WAITING_CREDENTIALS");
  check("supports() sempre false sem credencial", providerNoCred.supports("https://x.example/1") === false);
  process.env.AWIN_OAUTH_TOKEN = "test-token-0000000000000000";

  console.log("\n[15] AwinLinkProvider — flag LINKENGINE_AWIN=off desativa mesmo configurado");
  process.env.LINKENGINE_AWIN = "off";
  const providerDisabled = new AwinLinkProvider(linkClient);
  await providerDisabled.warmup();
  check("state = DISABLED", providerDisabled.health().state === "DISABLED");
  check("supports() false quando desativado", providerDisabled.supports("https://afiliada.example/produto/9") === false);
  delete process.env.LINKENGINE_AWIN;

  console.log("\n[16] redactEndpoint — nunca expõe o publisherId nos logs");
  process.env.AWIN_PUBLISHER_ID = "999888777";
  check("substitui o publisherId real por {publisherId}", redactEndpoint("https://api.awin.com/publishers/999888777/programmes") === "/publishers/{publisherId}/programmes");
  check("não sobra o valor real no resultado", !redactEndpoint("https://api.awin.com/publishers/999888777/awinfeeds/download/7-retail-pt_BR").includes("999888777"));

  console.log("\n[17] classifyError — auth vs rate_limit vs api");
  check("401/403 -> kind=auth", classifyError(new ConnectorAuthError(401, "https://x")).kind === "auth");
  check("429 -> kind=rate_limit", classifyError(new ConnectorHttpError(429, "https://x")).kind === "rate_limit");
  check("500 -> kind=api", classifyError(new ConnectorHttpError(500, "https://x")).kind === "api");
  check("timeout -> kind=api (sem status)", classifyError(new ConnectorTimeoutError("https://x", 8000)).kind === "api" && classifyError(new ConnectorTimeoutError("https://x", 8000)).status === null);

  console.log("\n[18] AwinConnector.health() — AUTH_ERROR (401 real do mock)");
  const authFailHttp: AwinHttp = {
    getJson: async () => { throw new ConnectorAuthError(401, "https://api.awin.com/publishers/x/programmes"); },
    postJson: async () => { throw new Error("n/a"); },
    getText: async () => { throw new Error("n/a"); },
  };
  const connAuthErr = new AwinConnector(new AwinApiClient(authFailHttp));
  await connAuthErr.search({ keywords: ["x"] });
  const healthAuthErr = await connAuthErr.health();
  check("state = AUTH_ERROR", healthAuthErr.state === "AUTH_ERROR");
  check("mensagem útil presente", healthAuthErr.message.length > 10);
  check("lastError nunca contém a palavra Bearer/token", !String(healthAuthErr.lastError).toLowerCase().includes("bearer"));

  console.log("\n[19] AwinConnector.health() — API_ERROR (500 real do mock)");
  const apiFailHttp: AwinHttp = {
    getJson: async () => { throw new ConnectorHttpError(500, "https://api.awin.com/publishers/x/programmes"); },
    postJson: async () => { throw new Error("n/a"); },
    getText: async () => { throw new Error("n/a"); },
  };
  const connApiErr = new AwinConnector(new AwinApiClient(apiFailHttp));
  await connApiErr.search({ keywords: ["x"] });
  const healthApiErr = await connApiErr.health();
  check("state = API_ERROR", healthApiErr.state === "API_ERROR");
  check("statusCode = 500 exposto para diagnóstico", healthApiErr.lastStatusCode === 500);

  console.log("\n[20] AwinConnector.health() — RATE_LIMIT (429 real do mock)");
  const rateLimitHttp: AwinHttp = {
    getJson: async () => { throw new ConnectorHttpError(429, "https://api.awin.com/publishers/x/programmes"); },
    postJson: async () => { throw new Error("n/a"); },
    getText: async () => { throw new Error("n/a"); },
  };
  const connRateLimit = new AwinConnector(new AwinApiClient(rateLimitHttp));
  await connRateLimit.search({ keywords: ["x"] });
  const healthRateLimit = await connRateLimit.health();
  check("state = RATE_LIMIT", healthRateLimit.state === "RATE_LIMIT");

  console.log("\n[21] Segurança — token e publisherId JAMAIS aparecem em nenhum log");
  const capturedLogs: string[] = [];
  const origLog = console.log;
  const origWarn = console.warn;
  console.log = (...args: unknown[]) => { capturedLogs.push(args.map(String).join(" ")); };
  console.warn = (...args: unknown[]) => { capturedLogs.push(args.map(String).join(" ")); };
  process.env.AWIN_OAUTH_TOKEN = "SEGREDO_SUPER_SECRETO_12345";
  process.env.AWIN_PUBLISHER_ID = "999888777";
  try {
    const secClient = new AwinApiClient(mockHttp({ programmes: [programme(1, "M1")] }));
    await secClient.listJoinedProgrammes();
    const secFailClient = new AwinApiClient(authFailHttp);
    await secFailClient.listJoinedProgrammes().catch(() => {});
  } finally {
    console.log = origLog;
    console.warn = origWarn;
  }
  const allLogs = capturedLogs.join("\n");
  check("token nunca aparece em nenhum log", !allLogs.includes("SEGREDO_SUPER_SECRETO_12345"));
  check("publisherId nunca aparece em nenhum log", !allLogs.includes("999888777"));
  check("header Authorization/Bearer nunca aparece em log", !allLogs.toLowerCase().includes("bearer "));

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error(e); process.exit(1); });
