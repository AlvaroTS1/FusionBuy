/**
 * Testes · Operação Loja Oficial
 * Peso comercial (composição pós-rank) + validação de credencial Awin.
 * O Ranking Engine NUNCA é tocado — testamos só a camada de composição.
 */
import { applyCommercialPreference, countBySource, isOfficialStore } from "../src/lib/commercial-preference";
import type { RankedProduct } from "../src/engines/ranking/ranking-engine";
import type { Product } from "../src/engines/product-index/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function prod(id: string, connector: string, store = "Loja", priceBRL = 100): Product {
  return {
    id, title: `Produto ${id}`, description: "",
    brand: { id: "b", name: "Marca", slug: "m" },
    category: { id: "c", name: "Cat", slug: "c" },
    imageUrl: "https://x/i.png", attributes: {},
    rating: 4, ratingCount: 10, popularity: 50,
    offers: [{ id: `${id}-o`, store, connector, priceBRL, url: "https://x/p", inStock: true, freeShipping: false, installments: null }],
  };
}
const rp = (id: string, connector: string, score: number, priceBRL = 100, store = "Loja"): RankedProduct => ({
  product: prod(id, connector, store, priceBRL), score, reason: "r",
});

function run() {
  console.log("[1] isOfficialStore — só Awin (feed do merchant) é oficial");
  check("awin -> oficial", isOfficialStore(prod("a", "awin")) === true);
  check("ebay -> NÃO oficial", isOfficialStore(prod("e", "ebay")) === false);
  check("seed -> NÃO oficial", isOfficialStore(prod("s", "seed")) === false);

  console.log("\n[2] Peso comercial — oficial passa marketplace de score PRÓXIMO (>= 90%)");
  const close = applyCommercialPreference([rp("ebay1", "ebay", 0.80), rp("awin1", "awin", 0.75)]);
  check("score 0.75 vs 0.80 (93%) -> oficial sobe", close[0].product.id === "awin1");

  console.log("\n[3] Peso comercial — oficial NUNCA passa produto claramente melhor");
  const far = applyCommercialPreference([rp("ebay1", "ebay", 0.90), rp("awin1", "awin", 0.60)]);
  check("score 0.60 vs 0.90 (67%) -> ordem do ranking mantida", far[0].product.id === "ebay1");

  console.log("\n[4] Sobe múltiplas posições enquanto os vizinhos forem próximos");
  const multi = applyCommercialPreference([
    rp("e1", "ebay", 0.80), rp("e2", "ebay", 0.79), rp("a1", "awin", 0.78),
  ]);
  check("oficial 0.78 sobe acima de 0.79 e 0.80 (ambos dentro de 10%)", multi[0].product.id === "a1");

  console.log("\n[5] Estabilidade — ordem entre produtos da MESMA origem nunca muda");
  const stable = applyCommercialPreference([
    rp("a1", "awin", 0.9), rp("a2", "awin", 0.8), rp("e1", "ebay", 0.85),
  ]);
  const awinOrder = stable.filter((r) => r.product.offers[0].connector === "awin").map((r) => r.product.id);
  check("a1 continua antes de a2", awinOrder.join(",") === "a1,a2");

  console.log("\n[6] Sem oficiais -> saída idêntica à entrada");
  const none = [rp("e1", "ebay", 0.9), rp("e2", "ebay", 0.5)];
  check("nada muda", applyCommercialPreference(none).map((r) => r.product.id).join(",") === "e1,e2");

  console.log("\n[6b] PREÇO — mesmo com score próximo, marketplace MUITO mais barato vence (Fusion Engine soberano)");
  const cheaperWins = applyCommercialPreference([
    rp("ebay1", "ebay", 0.80, 100), // R$100
    rp("awin1", "awin", 0.78, 200), // R$200 — oficial 2x mais caro, score dentro de 10% mas preço não
  ]);
  check("oficial 2x mais caro NÃO sobe mesmo com score próximo", cheaperWins[0].product.id === "ebay1");

  console.log("\n[6c] PREÇO — oficial até 15% mais caro ainda vence (equivalente)");
  const equivalentPrice = applyCommercialPreference([
    rp("ebay1", "ebay", 0.80, 100), // R$100
    rp("awin1", "awin", 0.78, 110), // R$110 — 10% mais caro, dentro da tolerância de 15%
  ]);
  check("oficial 10% mais caro -> sobe (dentro de 15%)", equivalentPrice[0].product.id === "awin1");

  console.log("\n[6d] PREÇO — oficial MAIS BARATO que o marketplace sempre vence (quando score também é próximo)");
  const officialCheaper = applyCommercialPreference([
    rp("ebay1", "ebay", 0.80, 150),
    rp("awin1", "awin", 0.75, 100), // mais barato E score dentro de 90%
  ]);
  check("oficial mais barato -> sobe", officialCheaper[0].product.id === "awin1");

  console.log("\n[6e] Motivo da decisão — promoção anexa explicação ao reason já exibido (Objetivo 7)");
  const withReason = applyCommercialPreference([rp("ebay1", "ebay", 0.80, 100), rp("awin1", "awin", 0.78, 100, "Nike BR")]);
  check("reason menciona 'loja oficial' e a loja real", /loja oficial \(Nike BR\)/.test(withReason[0].reason ?? ""));

  console.log("\n[7] countBySource — auditoria por origem");
  const counts = countBySource([prod("1", "ebay"), prod("2", "ebay"), prod("3", "awin"), prod("4", "seed")]);
  check("ebay=2 awin=1 seed=1", counts.ebay === 2 && counts.awin === 1 && counts.seed === 1);

  console.log("\n[8] Credencial Awin — presença, sem validar formato (decisão explícita)");
  process.env.AWIN_PUBLISHER_ID = "123456";
  process.env.AWIN_OAUTH_TOKEN = "qualquer-valor-nao-vazio";
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { awinConfig } = require("../src/engines/connectors/awin/config");
  check("token+publisherId não vazios -> hasCredentials true", awinConfig.hasCredentials === true);
  process.env.AWIN_PUBLISHER_ID = "";
  process.env.AWIN_OAUTH_TOKEN = "";
  check("vazio -> hasCredentials false", awinConfig.hasCredentials === false);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
