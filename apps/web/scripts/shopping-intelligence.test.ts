/**
 * Testes · Shopping Intelligence Engine™
 * Cobre: filtros humanos, selos de confiança (critério objetivo), detector
 * de inconsistências, gate de qualidade, sistema de explicação, painel de
 * auditoria (dados reais), detector de consulta complexa, enriquecimento
 * estruturado.
 */
import { DecisionEngine } from "../src/engines/decision/decision-engine";
import type { PurchaseIntent } from "../src/engines/intent/types";
import type { Product } from "../src/engines/product-index/types";
import { SMART_FILTERS, applySmartFilters, preferredBrandOption } from "../src/engines/shopping-intelligence/smart-filters";
import { computeTrustBadges } from "../src/engines/shopping-intelligence/trust-badges";
import { detectInconsistencies, excludeInconsistent } from "../src/engines/shopping-intelligence/consistency-detector";
import { evaluateQuality } from "../src/engines/shopping-intelligence/quality-gate";
import { buildTrustChecklist, explainComparison } from "../src/engines/shopping-intelligence/explanation";
import { buildRecommendationAudit } from "../src/engines/shopping-intelligence/audit-panel";
import { isComplexQuery } from "../src/engines/shopping-intelligence/complex-query";
import { mergeStructuredHints } from "../src/engines/shopping-intelligence/structured-enrichment";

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
    rawText: "", keywords: ["notebook"], category: null, brand: null, priceMax: null, priceMin: null,
    attributes: {}, goal: null, confidence: 0.5, source: "rules", model: null, color: null, gender: null,
    sport: null, use: null, features: [], restrictions: [], ...over,
  };
}

function prod(id: string, price: number, rating: number, ratingCount: number, popularity: number, over: Partial<Product> = {}): Product {
  return {
    id,
    title: `Produto ${id}`,
    description: "",
    brand: { id: "b-x", name: "Marca X", slug: "marca-x" },
    category: { id: "c", name: "Notebooks", slug: "notebooks" },
    imageUrl: "https://loja.example/img.png",
    attributes: {},
    rating,
    ratingCount,
    popularity,
    offers: [{ id: `${id}-o`, store: "Loja", connector: "seed", priceBRL: price, url: "https://loja.example/comprar", inStock: true, freeShipping: false, installments: null }],
    ...over,
  };
}

function run() {
  console.log("[1] Filtros humanos (Objetivo 2)");
  check("4 categorias de filtro (budget/delivery/condition/brand)", SMART_FILTERS.length === 4);
  check("applySmartFilters acrescenta, nunca substitui", applySmartFilters("notebook", ["ate 2000 reais", "intel"]) === "notebook ate 2000 reais intel");
  check("opção vazia ('Sem limite') não acrescenta nada", applySmartFilters("notebook", [""]) === "notebook");
  check("preferredBrandOption acha marca real do histórico", preferredBrandOption(["Dell", "Lenovo"]) === "Dell");
  check("sem histórico -> null (nunca fabrica preferência)", preferredBrandOption([]) === null);

  console.log("\n[2] Selos de confiança (Objetivo 5) — critério objetivo, nunca inventado");
  const candidates = [
    prod("A", 1000, 4.8, 500, 90),
    prod("B", 2000, 3.0, 2, 10),
    prod("C", 1500, 4.0, 50, 50),
  ];
  const badgesA = computeTrustBadges(candidates[0], candidates, "A");
  check("melhor preço + melhor avaliação + tendência + compra segura + melhor escolha (A é o mais barato e mais bem avaliado)", badgesA.length === 5);
  check("todo selo tem critério objetivo em texto (nunca vazio)", badgesA.every((b) => b.criterion.length > 0));
  const badgesB = computeTrustBadges(candidates[1], candidates, "A");
  check(
    "produto caro/mal avaliado só ganha o selo de segurança (estoque real), nenhum de mérito",
    badgesB.length === 1 && badgesB[0].id === "safe_purchase",
  );
  check("selo 'Entrega rápida' NUNCA existe (sem campo real de prazo no Product Index)", !badgesA.some((b) => b.id === ("fast_delivery" as never)));

  console.log("\n[3] Detector de inconsistências (Objetivo 6)");
  // 4+ produtos da MESMA categoria são necessários para calcular a mediana com segurança.
  const withOutlier = [prod("W", 950, 4, 10, 50), prod("X", 1000, 4, 10, 50), prod("Y", 1050, 4, 10, 50), prod("Z", 5, 4, 10, 50)]; // Z é outlier de preço
  const flagsZ = detectInconsistencies(withOutlier[3], withOutlier);
  check("preço extremamente baixo (mesma categoria) é sinalizado", flagsZ.some((f) => f.reason === "price_outlier_low"));
  check("outlier de preço É motivo de exclusão", excludeInconsistent(withOutlier).length === 3);

  const placeholderProduct = prod("P", 100, 4, 10, 50, { imageUrl: "https://picsum.photos/seed/x/500" });
  check("imagem placeholder é sinalizada (informativo)", detectInconsistencies(placeholderProduct, [placeholderProduct]).some((f) => f.reason === "missing_image"));
  check(
    "mas imagem placeholder sozinha NUNCA exclui (catálogo seed usa picsum de propósito — bug real encontrado e corrigido nesta Sprint)",
    excludeInconsistent([placeholderProduct]).length === 1,
  );

  const brokenProduct = prod("Q", 100, 4, 10, 50, { offers: [{ id: "q-o", store: "Loja", connector: "seed", priceBRL: 100, url: "", inStock: true, freeShipping: false, installments: null }] });
  check("oferta sem link é sinalizada", detectInconsistencies(brokenProduct, [brokenProduct]).some((f) => f.reason === "broken_offer" || f.reason === "no_valid_offer"));
  check("oferta quebrada É motivo de exclusão", excludeInconsistent([brokenProduct]).length === 0);

  const dupA = prod("D1", 300, 4, 10, 50, { title: "Mesmo Produto" });
  const dupB = prod("D2", 300, 4, 10, 50, { title: "Mesmo Produto" });
  check("duplicata (mesmo título+preço) é sinalizada", detectInconsistencies(dupA, [dupA, dupB]).some((f) => f.reason === "duplicate_listing"));

  // Bug real de produção (Missão DB): feed oficial da Awin repete título+preço
  // entre variantes de tamanho/cor do MESMO produto (SKUs diferentes) — não é
  // uma oferta falsa. excludeInconsistent tinha que apagar só as CÓPIAS EXTRAS
  // do grupo (mantendo a 1ª ocorrência, ordem já ranqueada), nunca o grupo
  // inteiro — apagar tudo tirava ~91% dos produtos oficiais Adidas da busca.
  const variantSameSku = [
    prod("V1", 300, 4, 10, 50, { title: "Tênis Adidas Superstar" }),
    prod("V2", 300, 4, 10, 50, { title: "Tênis Adidas Superstar" }),
    prod("V3", 300, 4, 10, 50, { title: "Tênis Adidas Superstar" }),
  ];
  const survivors = excludeInconsistent(variantSameSku);
  check("grupo de duplicatas (variantes de SKU) mantém a 1ª ocorrência, não apaga tudo", survivors.length === 1 && survivors[0].id === "V1");

  const clean = prod("C1", 100, 4, 10, 50);
  check("produto limpo não é sinalizado", detectInconsistencies(clean, [clean]).length === 0);
  check("excludeInconsistent mantém produtos limpos", excludeInconsistent([clean]).length === 1);

  console.log("\n[4] Gate de qualidade (Objetivo 10)");
  const engine = new DecisionEngine();
  const goodCandidates = [prod("N1", 3000, 4.5, 200, 85), prod("N2", 4000, 4.0, 50, 60)];
  const decision = engine.decide(intent({ priceMax: 5000 }), goodCandidates);
  check("decisão real tem main", decision.main !== null);
  const verdict = evaluateQuality(decision.main!, goodCandidates);
  check("pick com justificativa+evidência real e sem inconsistência pode virar destaque", verdict.canHighlight === true);
  const fakePick = { ...decision.main!, justification: "", evidence: [] };
  check("pick sem justificativa NUNCA pode ser destaque", evaluateQuality(fakePick, goodCandidates).canHighlight === false);

  // Regressão real encontrada em teste ao vivo desta Sprint: o gate de
  // qualidade estava barrando TODO produto com imagem picsum (ou seja, o
  // catálogo seed inteiro) só porque detectInconsistencies retornava
  // "missing_image" — mesmo esse motivo não sendo exclusion-worthy.
  const seedLikePick = { ...decision.main!, product: { ...decision.main!.product, imageUrl: "https://picsum.photos/seed/x/500" } };
  check(
    "pick com imagem placeholder (catálogo seed) AINDA pode virar destaque",
    evaluateQuality(seedLikePick, [seedLikePick.product]).canHighlight === true,
  );

  console.log("\n[5] Sistema de explicação (Objetivos 3 e 7)");
  const checklist = buildTrustChecklist(decision.main!.product, goodCandidates, intent());
  check("checklist tem 4 itens objetivos (nunca 'Entrega rápida' sem dado real)", checklist.length === 4);
  check("checklist nunca contém 'Entrega rápida'", !checklist.some((i) => i.label.toLowerCase().includes("entrega rápida")));
  const comparison = explainComparison(decision.main!, decision);
  check("explainComparison expõe a justificativa real do vencedor", comparison.won.justification === decision.main!.justification);
  check("explainComparison expõe os motivos reais de eliminação", Array.isArray(comparison.lostTo));

  console.log("\n[6] Painel de auditoria (Objetivo 4) — números reais, nunca estimados");
  const withBudget = [...goodCandidates, prod("N3", 9000, 4.9, 10, 20)]; // acima do orçamento
  const decisionWithElim = engine.decide(intent({ priceMax: 5000 }), withBudget);
  const audit = buildRecommendationAudit(decisionWithElim, withBudget, withBudget.length);
  check("found == total bruto passado", audit.found === withBudget.length);
  check("duplicates sempre 0 (Search Engine já deduplica)", audit.duplicates === 0);
  check("discarded == eliminated.total real", audit.discarded === decisionWithElim.eliminated.total);
  check("analyzed == considered real", audit.analyzed === decisionWithElim.considered);
  check("compared == analyzed (todos os sobreviventes são comparados)", audit.compared === audit.analyzed);
  check("selected conta picks distintos (main/economic/premium)", audit.selected >= 1 && audit.selected <= 3);

  console.log("\n[7] Detector de consulta complexa (Objetivo 12)");
  check("'notebook' (curta) NÃO é complexa", isComplexQuery("notebook") === false);
  check("'notebook dell i7' (curta, sem múltiplos sinais) NÃO é complexa", isComplexQuery("notebook dell i7") === false);
  check(
    "'Quero montar um PC para Unreal Engine 6 gastando até 8 mil' É complexa",
    isComplexQuery("Quero montar um PC para Unreal Engine 6 gastando até 8 mil") === true,
  );
  check(
    "'Quero um notebook parecido com um MacBook, mas mais barato' É complexa",
    isComplexQuery("Quero um notebook parecido com um MacBook, mas mais barato") === true,
  );
  check(
    "'Preciso de uma câmera para filmar casamento em ambiente escuro' É complexa",
    isComplexQuery("Preciso de uma câmera para filmar casamento em ambiente escuro") === true,
  );

  console.log("\n[8] Enriquecimento estruturado (Objetivo 12) — nunca texto livre");
  const merged = mergeStructuredHints("pc para jogos", { keywords: ["rtx", "4070"], category: null, brand: null, priceMax: 8000, attributes: {}, goal: null });
  check("mescla keywords+priceMax estruturados ao texto original", merged === "pc para jogos rtx 4070 ate 8000 reais");
  check("hints nulos -> texto original inalterado", mergeStructuredHints("pc para jogos", null) === "pc para jogos");

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
