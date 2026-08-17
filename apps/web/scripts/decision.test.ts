/* Testes do Decision Engine (Sprint 4). */
import { DecisionEngine } from "../src/engines/decision/decision-engine";
import { buildDecisionPrompt } from "../src/engines/decision/explain";
import type { PurchaseIntent } from "../src/engines/intent/types";
import type { Product } from "../src/engines/product-index/types";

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

function intent(over: Partial<PurchaseIntent> = {}): PurchaseIntent {
  return {
    rawText: "",
    keywords: ["tenis"],
    category: null,
    brand: null,
    priceMax: null,
    priceMin: null,
    attributes: {},
    goal: null,
    confidence: 0.5,
    source: "rules",
    model: null,
    color: null,
    gender: null,
    sport: null,
    use: null,
    features: [],
    restrictions: [],
    ...over,
  };
}

function prod(
  id: string,
  price: number,
  rating: number,
  ratingCount: number,
  popularity: number,
  opts: { brand?: string; stock?: boolean; noOffer?: boolean } = {},
): Product {
  const brand = opts.brand ?? "Nike";
  return {
    id,
    title: `Produto ${id}`,
    description: "",
    brand: { id: `b-${brand}`, name: brand, slug: brand.toLowerCase() },
    category: { id: "c", name: "Calçados", slug: "calcados" },
    imageUrl: "https://x/i.png",
    attributes: {},
    rating,
    ratingCount,
    popularity,
    offers: opts.noOffer
      ? []
      : [{ id: `${id}-o`, store: "Loja", connector: "seed", priceBRL: price, url: "https://x", inStock: opts.stock ?? true, freeShipping: false, installments: null }],
  };
}

const engine = new DecisionEngine();

function run() {
  console.log("\n[1] Decisao principal + orçamento + eliminacoes");
  const cands = [
    prod("A", 199.9, 4.3, 5210, 88),
    prod("B", 259.9, 4.4, 3021, 85),
    prod("C", 499.9, 4.7, 2143, 92),
    prod("D", 649.0, 4.8, 640, 70), // acima do orçamento -> eliminado
    prod("E", 350.0, 0, 0, 50), // sem avaliacao (dado real ausente)
  ];
  const d = engine.decide(intent({ priceMax: 500 }), cands);
  check("main nao e nulo", d.main !== null);
  check("main dentro do orçamento", d.main != null && Math.min(...d.main.product.offers.map((o) => o.priceBRL)) <= 500);
  check("considerou 4 (5 - 1 fora do orçamento)", d.considered === 4);
  check("eliminou 1 no total", d.eliminated.total === 1);
  check(
    "motivo = orçamento com contagem 1",
    d.eliminated.reasons.some((r) => r.reason.includes("orçamento") && r.count === 1),
  );
  check("considerados + eliminados = candidatos", d.considered + d.eliminated.total === cands.length);

  console.log("\n[2] Alternativas econômica e premium distintas da principal");
  check("economica presente", d.economic !== null);
  check("premium presente", d.premium !== null);
  check("economica != principal", d.economic?.product.id !== d.main?.product.id);
  check("premium != principal", d.premium?.product.id !== d.main?.product.id);
  // A (mais barato) e a melhor escolha; logo a ALTERNATIVA economica e o 2o mais barato (B).
  check("selo econômica aponta o mais barato (A)", d.picks.find((p) => p.category === "economica")?.product.id === "A");
  check("alternativa econômica e distinta e barata (B)", d.economic?.product.id === "B");
  check("alternativa premium e a mais cara dentro do orçamento (C=499,90)", d.premium?.product.id === "C");

  console.log("\n[3] Selos (6 categorias)");
  const cats = new Set(d.picks.map((p) => p.category));
  check("contem melhor_escolha", cats.has("melhor_escolha"));
  check("contem custo_beneficio", cats.has("custo_beneficio"));
  check("contem economica", cats.has("economica"));
  check("contem premium", cats.has("premium"));
  check("contem iniciantes", cats.has("iniciantes"));
  check("contem profissionais", cats.has("profissionais"));

  console.log("\n[4] Justificativas NUNCA inventam (produtos sem avaliacao real)");
  check("toda justificativa e nao-vazia", d.picks.every((p) => p.justification.length > 5));
  // Cenario so com produtos sem nota (como dados reais de ML/OFF): nunca citar 'nota'.
  const zero = engine.decide(intent(), [prod("Z1", 100, 0, 0, 60), prod("Z2", 200, 0, 0, 40)]);
  check("main definido mesmo sem avaliacao", zero.main !== null);
  check(
    "nenhuma justificativa/evidencia cita 'nota' quando nao ha avaliacao",
    zero.picks.every((p) => !p.justification.toLowerCase().includes("nota") && !p.evidence.some((e) => e.includes("nota"))),
  );

  console.log("\n[5] Filtro por marca");
  const branded = engine.decide(intent({ brand: "Nike" }), [
    prod("N1", 300, 4.5, 100, 80, { brand: "Nike" }),
    prod("X1", 250, 4.6, 200, 80, { brand: "Adidas" }),
  ]);
  check("elimina marca diferente", branded.eliminated.reasons.some((r) => r.reason.includes("marca")));
  check("main e Nike", branded.main?.product.brand.name === "Nike");

  console.log("\n[6] Sem estoque e sem oferta");
  const stockCase = engine.decide(intent(), [
    prod("OK", 100, 4.5, 50, 50),
    prod("OOS", 120, 4.4, 40, 40, { stock: false }),
    prod("NOOFF", 130, 4.2, 30, 30, { noOffer: true }),
  ]);
  check("elimina sem estoque", stockCase.eliminated.reasons.some((r) => r.reason.includes("estoque")));
  check("elimina sem oferta/preço", stockCase.eliminated.reasons.some((r) => r.reason.includes("oferta")));
  check("sobra apenas o disponivel (OK)", stockCase.considered === 1 && stockCase.main?.product.id === "OK");

  console.log("\n[7] Conjunto vazio e unico item");
  const empty = engine.decide(intent(), []);
  check("vazio -> main nulo", empty.main === null && empty.considered === 0);
  const single = engine.decide(intent(), [prod("S", 100, 4.5, 10, 10)]);
  check("unico -> main definido", single.main?.product.id === "S");
  check("unico -> sem alternativas distintas", single.economic === null && single.premium === null);

  console.log("\n[8] Sem orçamento -> nenhuma eliminacao por orçamento");
  const noBudget = engine.decide(intent({ priceMax: null }), [prod("A", 100, 4, 10, 10), prod("B", 9999, 4, 10, 10)]);
  check("nenhum motivo de orçamento", !noBudget.eliminated.reasons.some((r) => r.reason.includes("orçamento")));

  console.log("\n[9] Independencia do GPT + prompt factual");
  check("decide() nao recebe LLM (logica pura)", engine.decide.length <= 3);
  check("naturalLanguage comeca nula (sem GPT)", d.naturalLanguage === null);
  const prompt = buildDecisionPrompt(d);
  check("prompt cita o produto recomendado", d.main != null && prompt.includes(d.main.product.title));

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
