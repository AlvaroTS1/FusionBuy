/**
 * Testes · Feed Engine (Operação Feed Engine)
 * 100% offline/determinístico: CSV parser, normalizer, diff incremental,
 * scheduler. Nenhuma chamada de rede real — o downloader é testado à parte
 * (integração manual contra a Awin real, já feito na auditoria anterior).
 */
import { parseCsvRecords, parseAwinCsvFeed, CsvRecordParser, IncrementalAwinFeedParser } from "../src/engines/feed/csv-parser";
import { normalizeFeedRow, normalizeFeedRows } from "../src/engines/feed/normalizer";
import { computeFeedDiff } from "../src/engines/feed/importer";
import { isStale, selectDueMerchants, computeBackoffMs } from "../src/engines/feed/scheduler";
import { feedRecordToProduct, InMemoryFeedStore } from "../src/engines/feed/store";
import { parseFeedListCsv, selectFeedMerchants, isJoinedStatus, watchlistReport } from "../src/engines/feed/discovery";
import { FeedRegistry } from "../src/engines/feed/registry";
import { FeedOrchestrator } from "../src/engines/feed/orchestrator";
import type { FeedMerchantConfig, FeedProductRecord, FeedMerchantState } from "../src/engines/feed/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

const MERCHANT: FeedMerchantConfig = { merchantKey: "nike-br", merchantName: "Nike BR", awinAdvertiserId: 17652, feedId: "1001" };

function rec(externalId: string, overrides: Partial<FeedProductRecord> = {}): FeedProductRecord {
  return {
    merchantKey: "nike-br", merchantName: "Nike BR", externalId, gtin: null,
    title: `Produto ${externalId}`, description: "desc", brand: "Nike", category: "Calçados",
    priceBRL: 299.9, imageUrl: "https://x/i.png", deeplink: "https://nike.com.br/p1", inStock: true,
    ...overrides,
  };
}

function run() {
  console.log("[1] CSV parser — campos simples");
  const simple = parseCsvRecords("a,b,c\n1,2,3\n");
  check("2 linhas, 3 campos cada", simple.length === 2 && simple[1].length === 3 && simple[1][1] === "2");

  console.log("\n[2] CSV parser — aspas, vírgula dentro do campo, aspas escapadas");
  const quoted = parseCsvRecords('id,title\n1,"Tênis Nike, Preto ""Edição especial"""\n');
  check("vírgula dentro de aspas não quebra o campo", quoted[1][1] === 'Tênis Nike, Preto "Edição especial"');

  console.log("\n[3] CSV parser — quebra de linha dentro de campo entre aspas");
  const multiline = parseCsvRecords('id,desc\n1,"linha um\nlinha dois"\n2,normal\n');
  check("3 registros (cabeçalho não conta)", multiline.length === 3);
  check("newline preservado dentro do campo entre aspas", multiline[1][1] === "linha um\nlinha dois");
  check("linha seguinte não afetada", multiline[2][1] === "normal");

  console.log("\n[4] parseAwinCsvFeed — objetos com cabeçalho real da Awin");
  const csv = [
    "aw_product_id,product_name,aw_deep_link,search_price,currency,brand_name,category_name,in_stock,product_GTIN",
    '1001,"Tênis Nike Air Max",https://nike.com.br/p1,499.90,BRL,Nike,Calçados,1,7891234567890',
    '1002,Tênis Nike Revolution,https://nike.com.br/p2,299.90,BRL,Nike,Calçados,0,',
  ].join("\n");
  const rows = parseAwinCsvFeed(csv);
  check("2 linhas parseadas", rows.length === 2);
  check("aw_product_id correto", rows[0].aw_product_id === "1001");
  check("preço com vírgula decimal não quebra (ponto usado aqui)", rows[0].search_price === "499.90");

  console.log("\n[5] Normalizer — linha completa vira FeedProductRecord");
  const n1 = normalizeFeedRow(rows[0], MERCHANT);
  check("normaliza com sucesso", n1 !== null);
  check("preço convertido (BRL passa direto)", n1?.priceBRL === 499.9);
  check("GTIN capturado", n1?.gtin === "7891234567890");
  check("em estoque (in_stock=1)", n1?.inStock === true);
  const n2 = normalizeFeedRow(rows[1], MERCHANT);
  check("sem estoque (in_stock=0)", n2?.inStock === false);
  check("sem GTIN -> null (nunca inventa)", n2?.gtin === null);

  console.log("\n[6] Normalizer — descarta linha sem preço válido (nunca inventa)");
  const noPrice = normalizeFeedRow({ aw_product_id: "9", product_name: "X", aw_deep_link: "https://x" }, MERCHANT);
  check("sem preço -> null", noPrice === null);

  console.log("\n[7] Normalizer — descarta linha sem id/título/link (nunca inventa)");
  const incomplete = normalizeFeedRow({ search_price: "10" }, MERCHANT);
  check("sem id/titulo/link -> null", incomplete === null);

  console.log("\n[8] normalizeFeedRows — dedup por externalId");
  const dupCsv = normalizeFeedRows([rows[0], rows[0]], MERCHANT);
  check("linha duplicada -> 1 produto só", dupCsv.length === 1);

  console.log("\n[9] Importer — diff incremental (novos/alterados/removidos)");
  const current = [rec("a"), rec("b"), rec("c")];
  const incoming = [rec("a"), rec("b", { priceBRL: 199.9 }), rec("d")]; // c removido, b mudou, d é novo
  const diff = computeFeedDiff(current, incoming);
  check("1 novo (d)", diff.added.length === 1 && diff.added[0].externalId === "d");
  check("1 alterado (b, preço mudou)", diff.updated.length === 1 && diff.updated[0].externalId === "b");
  check("1 removido (c)", diff.removedIds.length === 1 && diff.removedIds[0] === "c");
  check("a não muda -> nem added nem updated", !diff.added.some((r) => r.externalId === "a") && !diff.updated.some((r) => r.externalId === "a"));

  console.log("\n[10] Importer — feed vazio remove tudo (nunca deixa lixo)");
  const emptyDiff = computeFeedDiff(current, []);
  check("todos removidos", emptyDiff.removedIds.length === 3 && emptyDiff.added.length === 0);

  console.log("\n[11] Importer — primeira sincronização (nada de current) só adiciona");
  const firstSync = computeFeedDiff([], incoming);
  check("tudo é 'added'", firstSync.added.length === incoming.length && firstSync.updated.length === 0);

  console.log("\n[12] Scheduler — isStale");
  const now = Date.parse("2026-07-19T12:00:00Z");
  const fresh: FeedMerchantState = { merchantKey: "nike-br", merchantName: "Nike BR", awinAdvertiserId: 1, feedId: "1", status: "ready", productCount: 10, lastSyncAt: new Date(now - 2 * 3600_000).toISOString(), lastDurationMs: 100, lastError: null, retryCount: 0, nextRetryAt: null };
  const old: FeedMerchantState = { ...fresh, lastSyncAt: new Date(now - 20 * 3600_000).toISOString() };
  const neverSynced: FeedMerchantState = { ...fresh, status: "idle", lastSyncAt: null };
  const errored: FeedMerchantState = { ...fresh, status: "error" };
  check("sincronizado há 2h (intervalo 12h) -> não estale", isStale(fresh, now, 12) === false);
  check("sincronizado há 20h (intervalo 12h) -> estale", isStale(old, now, 12) === true);
  check("nunca sincronizado -> estale", isStale(neverSynced, now, 12) === true);
  check("em erro -> sempre estale (tenta de novo)", isStale(errored, now, 12) === true);

  console.log("\n[13] Scheduler — selectDueMerchants");
  const due = selectDueMerchants([fresh, old, neverSynced], now, 12);
  check("só old e neverSynced estão due", due.length === 2 && due.every((s) => s.merchantKey === "nike-br"));

  console.log("\n[13b] Scheduler V2 — backoff exponencial (computeBackoffMs)");
  check("retryCount 0 -> 10min", computeBackoffMs(0) === 10 * 60 * 1000);
  check("retryCount 1 -> 20min (dobro)", computeBackoffMs(1) === 20 * 60 * 1000);
  check("retryCount 2 -> 40min", computeBackoffMs(2) === 40 * 60 * 1000);
  check("cresce sempre até o teto", computeBackoffMs(20) === 6 * 60 * 60 * 1000);
  check("nunca ultrapassa o teto de 6h", computeBackoffMs(100) <= 6 * 60 * 60 * 1000);

  console.log("\n[13c] Scheduler V2 — nextRetryAt no futuro NUNCA é due (backoff em andamento)");
  const backingOff: FeedMerchantState = { ...errored, nextRetryAt: new Date(now + 3600_000).toISOString() };
  const backoffExpired: FeedMerchantState = { ...errored, nextRetryAt: new Date(now - 1000).toISOString() };
  check("nextRetryAt no futuro -> não due mesmo em erro", isStale(backingOff, now, 12) === false);
  check("nextRetryAt no passado -> due normalmente", isStale(backoffExpired, now, 12) === true);

  console.log("\n[14] Store — feedRecordToProduct + conector 'awin-feed'");
  const product = feedRecordToProduct(rec("z"));
  check("id namespaced awin-feed:", product.id.startsWith("awin-feed:nike-br:"));
  check("connector = awin-feed", product.offers[0].connector === "awin-feed");
  check("preço/loja corretos", product.offers[0].priceBRL === 299.9 && product.offers[0].store === "Nike BR");

  console.log("\n[15] Discovery — parseFeedListCsv (formato real da doc oficial)");
  const listCsv = [
    "Advertiser ID,Advertiser Name,Primary Region,Membership Status,Feed ID,Feed Name,Language,Vertical,Last Imported,URL",
    '17652,Nike BR,BR,Joined,5001,Nike Product Feed,pt,Fashion,2026-07-18 10:00:00,https://productdata.awin.com/x',
    '79926,Adidas BR,BR,Joined,5002,Adidas Feed,pt,Fashion,2026-07-18 10:00:00,https://productdata.awin.com/y',
    '9,Fragrancedirect,GB,Not Joined,9,IR product feed,en,,2017-07-09 07:07:32,https://productdata.awin.com/z',
  ].join("\n");
  const listEntries = parseFeedListCsv(listCsv);
  check("3 entradas parseadas (inclusive 'Not Joined' — filtro é responsabilidade de quem chama)", listEntries.length === 3);
  check("Nike BR: advertiserId/feedId corretos", listEntries[0].advertiserId === 17652 && listEntries[0].feedId === "5001");
  check("Fragrancedirect presente (discovery.ts filtra depois, cruzando com programmes() real)", listEntries.some((e) => e.advertiserName === "Fragrancedirect"));

  console.log("\n[16] Discovery — cabeçalho ausente/errado nunca lança, devolve vazio");
  const badList = parseFeedListCsv("col1,col2\nval1,val2\n");
  check("sem colunas esperadas -> []", badList.length === 0);

  console.log("\n[16b] Discovery — selectFeedMerchants (token OAuth expirado + vários feeds por loja)");
  {
    const multi = parseFeedListCsv([
      "Advertiser ID,Advertiser Name,Primary Region,Membership Status,Feed ID,Feed Name",
      "17652,Nike BR,BR,Joined,5001,Nike Feed",
      "17652,Nike BR,BR,Joined,5009,Nike Outlet Feed",
      "79926,Adidas BR,BR,active,5002,Adidas Feed",
      "9,Fragrancedirect,GB,Not Joined,9,IR feed",
      "77,Loja Pendente,BR,Pending,77,Feed",
      "88,UK Store,GB,Joined,88,Feed",
    ].join("\n"));
    const viaApi = selectFeedMerchants(multi, new Set([17652]));
    check("com Publisher API: só advertisers aprovados por ela", viaApi.every((m) => m.awinAdvertiserId === 17652));
    check("com Publisher API: os 2 feeds da Nike entram", viaApi.length === 2);
    check("1º feed mantém a chave histórica", viaApi[0].merchantKey === "nike-br");
    check("2º feed ganha sufixo do feedId", viaApi[1].merchantKey === "nike-br-5009");
    const fallback = selectFeedMerchants(multi, new Set());
    check(
      "token expirado: cai no Membership Status, só BR aprovado",
      fallback.map((m) => m.merchantKey).join(",") === "nike-br,nike-br-5009,adidas-br",
    );
    const wl = watchlistReport(parseFeedListCsv(["Advertiser ID,Advertiser Name,Primary Region,Membership Status,Feed ID","1,AliExpress BR & LATAM,BR,Not Joined,10","1,AliExpress BR & LATAM,BR,Not Joined,11","2,Nike BR,BR,Joined,20"].join("\n")));
    check("watchlist: AliExpress com 2 feeds e status, Nike fora", wl.length === 1 && wl[0].feeds === 2 && wl[0].status === "Not Joined");
    check("isJoinedStatus recusa Not Joined/Pending", !isJoinedStatus("Not Joined") && !isJoinedStatus("pending") && isJoinedStatus("Joined"));
  }

  console.log("\n[17] CsvRecordParser — incremental, chunk arbitrário (corte no meio de um campo)");
  {
    const full = 'id,title\n1,"Tênis Nike, Preto"\n2,Simples\n';
    const parser = new CsvRecordParser();
    // corta bem no meio da palavra "Tênis" e no meio da vírgula-entre-aspas.
    const cut1 = full.slice(0, 12);
    const cut2 = full.slice(12);
    const records = [...parser.push(cut1), ...parser.push(cut2), ...parser.flush()];
    check("3 registros (cabeçalho+2 linhas), corte arbitrário não perde dado", records.length === 3);
    check("campo com vírgula entre aspas sobrevive ao corte", records[1][1] === "Tênis Nike, Preto");
  }

  console.log("\n[18] CsvRecordParser — aspas escapadas ('\"\"') exatamente na fronteira do chunk");
  {
    // campo: Edição ""especial"" -> quebra o chunk logo após o primeiro '\"' do escape.
    const field = 'Edição ""especial""';
    const full = `id,title\n1,"${field}"\n`;
    const boundary = full.indexOf('""') + 1; // corta entre os dois '"' do escape
    const parser = new CsvRecordParser();
    const records = [...parser.push(full.slice(0, boundary)), ...parser.push(full.slice(boundary)), ...parser.flush()];
    check("aspas escapadas sobrevivem mesmo cortando o chunk entre elas", records[1]?.[1] === 'Edição "especial"');
  }

  console.log("\n[19] CsvRecordParser — quebra de linha dentro de aspas, dividida em MUITOS chunks pequenos (1 char cada)");
  {
    const full = 'id,desc\n1,"linha um\nlinha dois\nlinha tres"\n2,fim\n';
    const parser = new CsvRecordParser();
    let records: string[][] = [];
    for (const ch of full) records = records.concat(parser.push(ch)); // 1 caractere por chunk — pior caso
    records = records.concat(parser.flush());
    check("newlines dentro de aspas preservados mesmo char-a-char", records[1]?.[1] === "linha um\nlinha dois\nlinha tres");
    check("linha seguinte ao campo multi-linha não é afetada", records[2]?.[1] === "fim");
  }

  console.log("\n[20] IncrementalAwinFeedParser — mesmo resultado do parser de string completa, processando em pedaços");
  {
    const csv = [
      "aw_product_id,product_name,aw_deep_link,search_price,currency,brand_name,category_name,in_stock,product_GTIN",
      '1001,"Tênis Nike Air Max",https://nike.com.br/p1,499.90,BRL,Nike,Calçados,1,7891234567890',
      '1002,Tênis Nike Revolution,https://nike.com.br/p2,299.90,BRL,Nike,Calçados,0,',
    ].join("\n") + "\n";
    const whole = parseAwinCsvFeed(csv);
    const incremental = new IncrementalAwinFeedParser();
    const mid = Math.floor(csv.length / 2);
    const chunked = [...incremental.push(csv.slice(0, mid)), ...incremental.push(csv.slice(mid)), ...incremental.flush()];
    check("2 linhas em ambos os modos", whole.length === 2 && chunked.length === 2);
    check("conteúdo idêntico processando string completa vs. em pedaços", JSON.stringify(whole) === JSON.stringify(chunked));
  }

  console.log("\n[21] InMemoryFeedStore — applyDiff + search + totalProductCount");
  (async () => {
    const store = new InMemoryFeedStore();
    await store.applyDiff("nike-br", { added: [rec("a"), rec("b", { title: "Nike Revolution 6" })], updated: [], removedIds: [] });
    const all = await store.search({ keywords: ["nike"] });
    check("2 produtos indexados", all.length === 2);
    const total = await store.totalProductCount();
    check("totalProductCount = 2", total === 2);
    await store.applyDiff("nike-br", { added: [], updated: [], removedIds: ["a"] });
    const afterRemove = await store.getByMerchant("nike-br");
    check("remoção reflete no store", afterRemove.length === 1 && afterRemove[0].externalId === "b");

    console.log("\n[22] FeedOrchestrator — modo 'due': só dispara merchants devidos, um por invocação HTTP isolada");
    process.env.AWIN_FEEDS = "orc-a:1:100:Orc A;orc-b:2:200:Orc B;orc-c:3:300:Orc C";
    delete process.env.AWIN_DATAFEED_API_KEY; // discovery.ts sem credenciais -> [] (zero rede), só o AWIN_FEEDS manual entra
    const orcStore = new InMemoryFeedStore();
    await orcStore.upsertMerchantState({
      merchantKey: "orc-a", merchantName: "Orc A", awinAdvertiserId: 1, feedId: "100", status: "ready",
      productCount: 5, lastSyncAt: new Date().toISOString(), lastDurationMs: 10, lastError: null, retryCount: 0, nextRetryAt: null,
    });
    // orc-b e orc-c nunca sincronizaram -> idle -> sempre due.

    const originalFetch = global.fetch;
    let concurrent = 0;
    let maxConcurrent = 0;
    let calls: string[] = [];
    function mockFetch(failMerchant: string | null) {
      calls = [];
      concurrent = 0;
      maxConcurrent = 0;
      (global as any).fetch = async (url: string) => {
        calls.push(url);
        concurrent++;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await new Promise((r) => setTimeout(r, 30));
        concurrent--;
        const merchantKey = new URL(url).searchParams.get("merchant");
        const ok = merchantKey !== failMerchant;
        return {
          status: ok ? 200 : 500,
          json: async () => ({
            results: [{ merchantKey, ok, added: ok ? 1 : 0, updated: 0, removed: 0, total: ok ? 1 : 0, durationMs: 30, error: ok ? null : "falha simulada" }],
          }),
        } as any;
      };
    }

    mockFetch("orc-c"); // orc-c falha de propósito — prova que isso não derruba orc-b
    const orcRegistry1 = new FeedRegistry(orcStore);
    const orchestrator1 = new FeedOrchestrator(orcRegistry1);
    const dueReport = await orchestrator1.dispatch({ origin: "https://x.test", adminSecret: "s", mode: "due", concurrency: 2, budgetMs: 10_000 });
    check("orc-a (recém-sincronizado) NÃO é chamado em modo due", !calls.some((u) => u.includes("merchant=orc-a")));
    check("orc-b e orc-c (idle) SÃO chamados em modo due", calls.some((u) => u.includes("merchant=orc-b")) && calls.some((u) => u.includes("merchant=orc-c")));
    check("falha de orc-c não impede sucesso de orc-b (unidades independentes)", dueReport.succeeded === 1 && dueReport.failed === 1);
    check("concorrência respeitada (<=2 invocações simultâneas)", maxConcurrent <= 2);

    console.log("\n[23] FeedOrchestrator — modo 'all': ignora staleness, dispara todos");
    mockFetch(null);
    const orcRegistry2 = new FeedRegistry(orcStore);
    const orchestrator2 = new FeedOrchestrator(orcRegistry2);
    const allReport = await orchestrator2.dispatch({ origin: "https://x.test", adminSecret: "s", mode: "all", concurrency: 3, budgetMs: 10_000 });
    check("modo 'all' chama TODOS os 3, inclusive o recém-sincronizado orc-a", calls.length === 3 && calls.some((u) => u.includes("merchant=orc-a")));
    check("todos com sucesso (mock sem falha)", allReport.succeeded === 3 && allReport.failed === 0);

    console.log("\n[24] FeedOrchestrator — orçamento de tempo esgotado: excedentes ficam 'deferred', nunca travam a invocação");
    mockFetch(null);
    const orcRegistry3 = new FeedRegistry(orcStore);
    const orchestrator3 = new FeedOrchestrator(orcRegistry3);
    const budgetReport = await orchestrator3.dispatch({ origin: "https://x.test", adminSecret: "s", mode: "all", concurrency: 1, budgetMs: -1 });
    check("nenhuma chamada HTTP disparada (orçamento já esgotado antes do 1º lote)", calls.length === 0);
    check("todos os 3 merchants ficam 'deferred' (serão pegos na próxima invocação)", budgetReport.deferred === 3 && budgetReport.dispatched === 0);

    (global as any).fetch = originalFetch;
    delete process.env.AWIN_FEEDS;

    console.log("\n[25] Regressão AWIN — InMemoryFeedStore.search: token da marca não pode 'carregar' o resto sozinho");
    {
      const s2 = new InMemoryFeedStore();
      await s2.applyDiff("nike-br", {
        added: [
          rec("tenis", { title: "Tênis Nike Air Max Masculino", brand: "Nike", category: "Calçados Esportivos" }),
          rec("short", { title: "Shorts Nike Dri-FIT Park 3 Masculino", brand: "Nike", category: "Vestuário Esportivo" }),
        ],
        updated: [], removedIds: [],
      });
      const result = await s2.search({ keywords: ["tenis", "nike"], brand: "Nike" });
      check("busca 'tênis nike' encontra o tênis", result.some((p) => p.title.includes("Tênis")));
      check("busca 'tênis nike' NÃO encontra o short (token 'nike' sozinho não basta mais)", !result.some((p) => p.title.includes("Shorts")));
      const brandOnly = await s2.search({ keywords: ["nike"], brand: "Nike" });
      check("busca só 'nike' (sem tipo) continua trazendo os dois", brandOnly.length === 2);
    }

    console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
    if (failed > 0) process.exit(1);
  })();
}

run();
