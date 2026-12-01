/**
 * Testes · Amazon Search Provider
 * Não é um MarketplaceConnector: nunca retorna Product, só um match de
 * keyword->link de afiliado. Cobre casamento determinístico, o caso real que
 * motivou a normalização própria (tv 55 vs tv 50 polegadas) e enabled=false.
 */
import { matchAmazonSearch } from "../src/engines/connectors/amazon-search/matcher";
import { AMAZON_SEARCH_CATALOG } from "../src/engines/connectors/amazon-search/catalog";
import type { AmazonSearchEntry } from "../src/engines/connectors/amazon-search/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function run() {
  console.log("[1] Catálogo — 20 entradas reais, todas habilitadas por padrão");
  check("20 entradas", AMAZON_SEARCH_CATALOG.length === 20);
  check("todas com busca amazon.com.br + tag fusionbuybr-20", AMAZON_SEARCH_CATALOG.every((e) => e.affiliateUrl.startsWith("https://www.amazon.com.br/s?k=") && e.affiliateUrl.endsWith("&tag=fusionbuybr-20")));
  check("nenhuma usa a conta atsautomacoes-20", AMAZON_SEARCH_CATALOG.every((e) => !e.affiliateUrl.includes("atsautomacoes")));
  check("todas enabled", AMAZON_SEARCH_CATALOG.every((e) => e.enabled));

  console.log("\n[2] Casamento exato — cada uma das 20 keywords casa consigo mesma");
  check("todas casam", AMAZON_SEARCH_CATALOG.every((e) => matchAmazonSearch(e.keyword)?.affiliateUrl === e.affiliateUrl));

  console.log("\n[3] Casamento dentro de uma frase maior");
  check("'quero um iphone 17 pro max novo' casa com iphone 17 pro max", matchAmazonSearch("quero um iphone 17 pro max novo")?.keyword === "iphone 17 pro max");
  check("'cadeira gamer confortável' casa", matchAmazonSearch("cadeira gamer confortável")?.keyword === "cadeira gamer");

  console.log("\n[4] Números distinguem keywords (motivo da normalização própria)");
  check("'tv 55 polegadas 4k' casa com a de 55, não a de 50", matchAmazonSearch("tv 55 polegadas 4k")?.keyword === "tv 55 polegadas");
  check("'tv 50 polegadas 4k' casa com a de 50, não a de 55", matchAmazonSearch("tv 50 polegadas 4k")?.keyword === "tv 50 polegadas");
  check("'tv 42 polegadas' (tamanho fora do catálogo) não casa nenhuma das duas", matchAmazonSearch("tv 42 polegadas") === null);

  console.log("\n[5] Sem match honesto");
  check("consulta sem relação -> null", matchAmazonSearch("parafusadeira bosch") === null);
  check("texto vazio -> null", matchAmazonSearch("") === null);
  check("só espaços -> null", matchAmazonSearch("   ") === null);

  console.log("\n[6] enabled=false nunca aparece");
  const disabledCatalog: AmazonSearchEntry[] = [{ keyword: "produto teste", affiliateUrl: "https://link.amazon/TESTE", enabled: false }];
  check("entrada desabilitada não casa mesmo com texto exato", matchAmazonSearch("produto teste", disabledCatalog) === null);

  console.log("\n[7] Acento/caixa não importam (reaproveita normalize do Query Engine)");
  check("'ÓCULOS' (maiúsculo) casa com óculos", matchAmazonSearch("ÓCULOS de sol") !== null);
  check("'oculos' (sem acento) casa com óculos", matchAmazonSearch("quero oculos") !== null);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();

// Conta correta (01/12/2026): fusionbuybr-20, nunca atsautomacoes-20.
import("../src/engines/connectors/amazon-search/link").then(({ buildAmazonSearchUrl, amazonAssociateTag }) => {
  let ok = 0, bad = 0;
  const c = (n: string, v: boolean) => { if (v) ok++; else { bad++; console.log("  FAIL · " + n); } };
  c("tag padrão é fusionbuybr-20", amazonAssociateTag() === "fusionbuybr-20");
  process.env.AMAZON_ASSOCIATE_TAG = "atsautomacoes-20";
  c("env com atsautomacoes-20 é recusada", amazonAssociateTag() === "fusionbuybr-20");
  process.env.AMAZON_ASSOCIATE_TAG = "lixo";
  c("env inválida é recusada", amazonAssociateTag() === "fusionbuybr-20");
  delete process.env.AMAZON_ASSOCIATE_TAG;
  c("URL codifica acento/espaço", buildAmazonSearchUrl("óculos de sol") === "https://www.amazon.com.br/s?k=%C3%B3culos%20de%20sol&tag=fusionbuybr-20");
  console.log(`[link] ${ok} ok, ${bad} falhas`);
  if (bad) process.exit(1);
});
