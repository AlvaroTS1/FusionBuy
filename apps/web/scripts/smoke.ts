/* Smoke test dos motores deterministicos (sem Next, sem rede). */
import { parseByRules } from "../src/engines/intent/rule-parser";
import { MemoryProductRepository } from "../src/engines/product-index/memory-repository";
import { rank } from "../src/engines/ranking/ranking-engine";
import { bestPrice } from "../src/engines/product-index/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  PASS · ${name}`);
  } else {
    failed++;
    console.log(`  FAIL · ${name}`);
  }
}

async function run() {
  console.log("\n[1] Intent · parser por regras");
  const intent = parseByRules("Quero um tênis para corrida até 500 reais");
  console.log("   intent:", JSON.stringify({ cat: intent.category, price: intent.priceMax, kw: intent.keywords }));
  check("extrai priceMax = 500", intent.priceMax === 500);
  check("detecta categoria de calçados", (intent.category ?? "").toLowerCase().includes("calçad"));
  check("extrai keyword 'tenis'/'corrida'", intent.keywords.some((k) => /tenis|tênis|corrida/.test(k)));

  console.log("\n[2] Product Index · busca em memoria");
  const repo = new MemoryProductRepository();
  const found = await repo.query({ keywords: intent.keywords, priceMax: intent.priceMax });
  console.log(`   ${found.length} produtos <= R$500 para 'tênis corrida'`);
  check("retorna ao menos 2 produtos", found.length >= 2);
  check("todos respeitam o teto de preço", found.every((p) => bestPrice(p) <= 500));

  console.log("\n[3] Ranking · ordenacao");
  const ranked = rank(found, "price_asc");
  check("ordena por menor preço", ranked.length < 2 || bestPrice(ranked[0].product) <= bestPrice(ranked[1].product));
  const byRelevance = rank(found, "relevance");
  check("relevância produz score e razão", byRelevance.every((r) => typeof r.score === "number" && r.reason.length > 0));

  console.log("\n[4] Ranking · caso TV para Playstation");
  const tvIntent = parseByRules("TV para jogar Playstation 5 4K");
  const tvs = await repo.query({ keywords: tvIntent.keywords });
  check("encontra ao menos 1 TV", tvs.length >= 1);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
