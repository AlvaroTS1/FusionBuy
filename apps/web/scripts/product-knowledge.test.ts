/**
 * Testes · Product Knowledge + Confidence + Search Quality (Sprint Vision)
 * Cobre Objetivos 4/5/6/7/8/9/14/15 e o BENCHMARK do Objetivo 18.
 */
import { extractKnowledge, detectCategory, detectBrand, detectModel, detectImpossible } from "../src/engines/product-knowledge";
import { assessConfidence } from "../src/engines/confidence";
import { validateResults } from "../src/engines/search-quality";
import { gateQuery } from "../src/lib/query-gate";
import type { Product } from "../src/engines/product-index/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function prod(id: string, title: string, categoryName: string, attributes: Record<string, string> = {}): Product {
  return {
    id, title, description: "",
    brand: { id: "b", name: "Marca", slug: "marca" },
    category: { id: "c", name: categoryName, slug: "cat" },
    imageUrl: "https://loja.example/i.png", attributes,
    rating: 4, ratingCount: 10, popularity: 50,
    offers: [{ id: `${id}-o`, store: "Loja", connector: "seed", priceBRL: 100, url: "https://loja.example/x", inStock: true, freeShipping: false, installments: null }],
  };
}

function run() {
  console.log("[1] Detector de Categoria (Objetivo 7)");
  check("'ssd' -> hardware", detectCategory("ssd")?.category === "hardware");
  check("'notebook dell' -> notebook", detectCategory("notebook dell")?.category === "notebook");
  check("'tenis nike' -> calcados", detectCategory("tenis nike")?.category === "calcados");
  check("'perfume dior' -> perfume", detectCategory("perfume dior")?.category === "perfume");
  check("'placa de video' (multi-palavra) -> hardware", detectCategory("placa de video rtx")?.category === "hardware");
  check("'xyzland' (desconhecido) -> null", detectCategory("xyzland") === null);
  // Etapa 3 (02/12/2026): linha mais longa vence — relógios Galaxy Watch eram descartados como "não é celular".
  check("'galaxy watch' -> relogio (não celular)", detectCategory("galaxy watch")?.category === "relogio");
  check("'apple watch' -> relogio", detectCategory("apple watch")?.category === "relogio");
  check("'galaxy s24' continua celular", detectCategory("galaxy s24")?.category === "celular");
  // Em produção a consulta chega reescrita: "Galaxy Watch" → "galaxy relógio".
  check("'galaxy relogio' (reescrita) -> relogio", extractKnowledge("galaxy relógio").category === "relogio");
  check("'notebook rtx 4060' continua hardware (NVIDIA não faz notebook)", detectCategory("notebook rtx 4060")?.category === "hardware");
  check("'iphone 15 caixa lacrada' continua celular", detectCategory("iphone 15 caixa lacrada")?.category === "celular");
  {
    const watch = prod("gw", "Smartwatch Samsung Galaxy Watch6 Classic LTE 43mm", "Relógios");
    const combo = prod("gc", "Capa para Galaxy Watch 44mm", "Acessórios");
    const { kept } = validateResults({ category: extractKnowledge("Galaxy Watch").category, brand: null, text: "Galaxy Watch" }, [watch, combo]);
    check("'Galaxy Watch' mantém o relógio Galaxy Watch6", kept.some((p) => p.id === "gw"));
    check("'Galaxy Watch' não mantém a capa", !kept.some((p) => p.id === "gc"));
  }

  console.log("\n[2] Detector de Marca (Objetivo 8)");
  check("'ssd samsung 990' -> samsung", detectBrand("ssd samsung 990") === "samsung");
  check("'mouse logitech' -> logitech", detectBrand("mouse logitech") === "logitech");
  check("'teclado redragon' -> redragon", detectBrand("teclado redragon") === "redragon");
  check("'sem marca conhecida' -> null", detectBrand("produto generico") === null);

  console.log("\n[3] Detector de Modelo (Objetivo 9)");
  check("'rtx 5070 ti' -> linha rtx", detectModel("rtx 5070 ti")?.line === "rtx");
  check("'rtx 5070 ti' -> full captura numero+sufixo", (detectModel("rtx 5070 ti")?.full ?? "").includes("5070"));
  check("'ryzen 9800x3d' -> linha ryzen", detectModel("ryzen 9800x3d")?.line === "ryzen");
  check("'iphone 16 pro' -> linha iphone", detectModel("iphone 16 pro")?.line === "iphone");
  check("'galaxy s25 ultra' -> linha galaxy", detectModel("galaxy s25 ultra")?.line === "galaxy");
  check("'mouse comum' -> sem modelo", detectModel("mouse comum") === null);

  console.log("\n[4] Produto Impossível (Objetivo 6)");
  const imp = detectImpossible("rtx samsung");
  check("'rtx samsung' -> impossível", imp !== null);
  check("'rtx samsung' -> mensagem com humor cita NVIDIA", (imp?.funny ?? "").toLowerCase().includes("nvidia"));
  check("'iphone dell' -> impossível (Dell não faz iPhone)", detectImpossible("iphone dell") !== null);
  check("'playstation lenovo' -> impossível (Lenovo não faz PlayStation)", detectImpossible("playstation lenovo") !== null);
  check("'ssd coca-cola' -> impossível (marca não-tech)", detectImpossible("ssd coca-cola") !== null);
  check("'notebook dell rtx 4060' -> NÃO impossível (Dell integra RTX)", detectImpossible("notebook dell rtx 4060") === null);
  check("'ssd samsung' -> NÃO impossível (Samsung faz SSD)", detectImpossible("ssd samsung") === null);
  check("'rtx nvidia' -> NÃO impossível (mesma marca)", detectImpossible("rtx nvidia") === null);
  check("'ryzen corsair' -> NÃO impossível (Corsair faz componente de PC)", detectImpossible("ryzen corsair") === null);

  console.log("\n[5] Confidence Engine (Objetivo 4)");
  check("'ssd samsung 990 pro' -> clear", assessConfidence("ssd samsung 990 pro").level === "clear");
  check("'rtx 5070 ti' -> clear", assessConfidence("rtx 5070 ti").level === "clear");
  check("'notebook dell i7 32gb' -> clear", assessConfidence("notebook dell i7 32gb").level === "clear");
  check("'ssd' sozinho -> ambiguous", assessConfidence("ssd").level === "ambiguous");
  check("'nike' sozinho -> ambiguous (só marca)", assessConfidence("nike").level === "ambiguous");
  check("'rtx samsung' -> impossible", assessConfidence("rtx samsung").level === "impossible");
  check("'asdfgh' -> insufficient", assessConfidence("asdfgh").level === "insufficient");
  check("clear -> shouldSearch true", assessConfidence("rtx 5070 ti").shouldSearch === true);
  check("ambiguous -> shouldSearch false", assessConfidence("ssd").shouldSearch === false);
  check("ambiguous informa missingInformation", assessConfidence("ssd").missingInformation.length > 0);

  console.log("\n[6] Query Gate — clarificação inteligente (Objetivo 5)");
  check("'ssd' -> pergunta", gateQuery("ssd").action === "clarify");
  check("'ssd samsung 990 pro' -> pesquisa (não pergunta)", gateQuery("ssd samsung 990 pro").action === "search");
  check("'notebook dell i7 32gb' -> pesquisa", gateQuery("notebook dell i7 32gb").action === "search");
  check("'rtx 5070 ti' -> pesquisa", gateQuery("rtx 5070 ti").action === "search");
  check("'nike' -> pergunta", gateQuery("nike").action === "clarify");
  check("'mouse' -> pergunta", gateQuery("mouse").action === "clarify");
  check("'rtx samsung' -> impossível (humor, não pesquisa)", gateQuery("rtx samsung").action === "impossible");
  check("'iphone dell' -> impossível", gateQuery("iphone dell").action === "impossible");
  check("'playstation lenovo' -> impossível", gateQuery("playstation lenovo").action === "impossible");
  check("'ssd coca-cola' -> impossível", gateQuery("ssd coca-cola").action === "impossible");

  console.log("\n[7] Search Quality — anti-resultado-ridículo (Objetivos 14/15)");
  const musicResult = prod("apple:1", "Negro Drama", "Hip-Hop/Rap", { tipo: "song" });
  const notebookResult = prod("nb:1", "Notebook Acer Nitro 5", "Notebooks");
  const mixed = [musicResult, notebookResult];
  const q1 = validateResults({ category: "notebook", brand: null }, mixed);
  check("busca 'notebook' descarta a música", q1.kept.length === 1 && q1.kept[0].id === "nb:1");
  check("descarte marca como mídia", q1.discarded.some((d) => d.reason === "media_not_product"));
  const q2 = validateResults({ category: "notebook", brand: null }, [prod("tv:1", "Smart TV LG 55", "TVs")]);
  check("busca 'notebook' descarta uma TV (categoria errada)", q2.kept.length === 0 && q2.discarded[0].reason === "category_mismatch");
  const q3 = validateResults({ category: null, brand: null }, [musicResult]);
  check("mídia é descartada mesmo sem categoria no pedido", q3.kept.length === 0);
  const q4 = validateResults({ category: "notebook", brand: null }, [notebookResult]);
  check("produto correto é mantido", q4.kept.length === 1);

  console.log("\n[7b] Search Quality — filtra ACESSÓRIO quando pedem o produto principal");
  const fridge = prod("f1", "Ímãs de geladeira Fridge magnets", "Casa");
  const realFridge = prod("f2", "Geladeira Brastemp Frost Free 375L", "Eletrodomésticos");
  const qFridge = validateResults({ category: "eletrodomestico", brand: null, text: "geladeira" }, [fridge, realFridge]);
  check("'geladeira' descarta 'ímãs de geladeira'", !qFridge.kept.some((p) => p.id === "f1"));
  check("'geladeira' mantém a geladeira real", qFridge.kept.some((p) => p.id === "f2"));
  const iphoneCover = prod("i1", "Back Glass Cover For Apple iPhone 16", "Cell Phones");
  const realIphone = prod("i2", "Apple iPhone 16 128GB Black Unlocked", "Cell Phones");
  const qPhone = validateResults({ category: "celular", brand: "apple", text: "iphone 16" }, [iphoneCover, realIphone]);
  check("'iphone 16' descarta capa/back glass", !qPhone.kept.some((p) => p.id === "i1") && qPhone.kept.some((p) => p.id === "i2"));
  const wantCase = validateResults({ category: "celular", brand: "apple", text: "capa iphone" }, [iphoneCover]);
  check("mas 'capa iphone' MANTÉM capas (usuário pediu o acessório)", wantCase.kept.length === 1);

  console.log("\n[8] BENCHMARK (Objetivo 18) — 20 consultas reais");
  // Esperado: consultas com marca+categoria OU modelo -> 'search' (interpretadas certas).
  const benchmark: Array<[string, "search" | "clarify" | "impossible"]> = [
    ["SSD Samsung 990 PRO", "search"],
    ["RTX 5070", "search"],
    ["Ryzen 9800X3D", "search"],
    ["Notebook Dell", "search"],
    ["Tênis Nike", "search"],
    ["Tênis Adidas", "search"],
    ["Perfume Dior", "search"],
    ["iPhone", "search"],
    // "Galaxy" sozinho é legitimamente ambíguo (Galaxy S / Tab / Watch / Buds),
    // igual a "Apple" — o correto é PERGUNTAR qual linha, não chutar.
    ["Galaxy", "clarify"],
    ["PlayStation", "search"],
    ["Xbox", "search"],
    ["Monitor LG", "search"],
    ["TV Samsung", "search"],
    ["Air Fryer", "search"],
    ["Mouse Logitech", "search"],
    ["Teclado Redragon", "search"],
    ["Cadeira Gamer", "search"],
    ["Headset HyperX", "search"],
    ["Smartwatch Garmin", "search"],
    ["Drone DJI", "search"],
  ];
  let hits = 0;
  for (const [query, expected] of benchmark) {
    const action = gateQuery(query).action;
    const ok = action === expected;
    if (ok) hits++;
    console.log(`  ${ok ? "✓" : "✗"} "${query}" -> ${action} (esperado ${expected})`);
  }
  console.log(`  -> ${hits}/${benchmark.length} corretas (19 buscam direto, 1 pergunta com razão: Galaxy é ambíguo)`);
  check(`benchmark: ${hits}/${benchmark.length} interpretadas corretamente`, hits === benchmark.length);

  console.log("\n[9] Nenhuma consulta do benchmark produz resultado impossível/ridículo por engano");
  for (const [query] of benchmark) {
    const k = extractKnowledge(query);
    if (k.impossible) { check(`"${query}" marcado impossível INDEVIDAMENTE`, false); }
  }
  check("nenhum falso-impossível no benchmark", true);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
