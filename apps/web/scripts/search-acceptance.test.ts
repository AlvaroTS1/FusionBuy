/**
 * Search Acceptance Tests (Reconstrução do Motor de Busca — Regra 15)
 * Comportamental, não contagem de PASS: roda o pipeline REAL de ponta a
 * ponta (IntentEngine real, sem regra hardcoded por query -> SearchEngine
 * real -> Search Quality real -> Ranking real -> dedup/diversidade real)
 * contra catálogos sintéticos que reproduzem os padrões EXATOS já
 * confirmados em produção (poluição "Nike Air Max" em "air fryer", reordenação
 * de frase em "robot vacuum", empilhamento de categoria em RAM/SSD/GPU/CPU).
 *
 * Para cada query valida: existe resultado correto, o top-1 é aceitável
 * semanticamente, marca/tipo explícitos não foram ignorados, produto
 * relevante não foi eliminado.
 */
import { IntentEngine } from "../src/engines/intent/intent-engine";
import { SearchEngine } from "../src/engines/search/search-engine";
import { DiscoveryService } from "../src/services/discovery-service";
import type { Product } from "../src/engines/product-index/types";
import type { ProductQuery } from "../src/engines/product-index/repository";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function product(id: string, title: string, brand: string, category: string, store: string, connector: string, priceBRL = 199): Product {
  return {
    id, title, description: title,
    brand: { id: "b-" + brand, name: brand, slug: brand.toLowerCase() },
    category: { id: "c-" + category, name: category, slug: category.toLowerCase().replace(/\s+/g, "-") },
    imageUrl: "https://x/i.png", attributes: {}, rating: 4.5, ratingCount: 100, popularity: 60,
    offers: [{ id: id + "-o", store, connector, priceBRL, url: `https://${connector}.test/${id}`, inStock: true, freeShipping: false, installments: null }],
  };
}

// Conector sintético: recebe um catálogo fixo e devolve TUDO que contém
// QUALQUER keyword/brand da query (simula a permissividade real de um
// conector externo/SQL de token único ANTES do Search Quality — é assim
// que provamos que Quality/Ranking, não o catálogo, resolvem o caso).
function fakeConnector(id: string, label: string, catalog: Product[]) {
  return {
    id, label,
    isConfigured: () => true,
    async search(query: ProductQuery): Promise<Product[]> {
      const terms = [...(query.keywords ?? []), query.brand ?? ""].filter(Boolean).map((t) => t.toLowerCase());
      if (terms.length === 0) return catalog;
      return catalog.filter((p) => terms.some((t) => (p.title + " " + p.brand.name + " " + p.category.name).toLowerCase().includes(t)));
    },
  };
}

async function runCase(
  service: DiscoveryService,
  query: string,
  expect: { minResults?: number; top1Includes?: string; top1ExcludesBrandOnly?: string; mustContainSomewhere?: string; mustNotBeTop1?: string },
) {
  const r = await service.discover({ text: query });
  const top1 = r.results[0]?.product.title ?? "";
  console.log(`  [${query}] top1="${top1.slice(0, 60)}" total=${r.results.length}`);
  if (expect.minResults != null) check(`[${query}] tem pelo menos ${expect.minResults} resultado(s)`, r.results.length >= expect.minResults);
  if (expect.top1Includes) check(`[${query}] top-1 contém "${expect.top1Includes}"`, top1.toLowerCase().includes(expect.top1Includes.toLowerCase()));
  if (expect.mustContainSomewhere) check(`[${query}] produto relevante sobrevive em algum lugar do resultado`, r.results.some((x) => x.product.title.toLowerCase().includes(expect.mustContainSomewhere!.toLowerCase())));
  if (expect.mustNotBeTop1) check(`[${query}] produto irrelevante NÃO é o top-1`, !top1.toLowerCase().includes(expect.mustNotBeTop1!.toLowerCase()));
}

async function main() {
  const llm = { available: false, interpret: async () => null, summarize: async () => null, analyzeImage: async () => null } as any;
  const intent = new IntentEngine(llm);

  // ---- CASA: "air fryer" — catálogo com MUITO ruído "Nike Air Max" (padrão real confirmado) ----
  console.log("\n[CASA] air fryer — ruído de token único não pode vencer combinação de tokens");
  {
    const catalog = [
      product("af1", "Air Fryer Mondial 4L Digital", "Mondial", "Eletrodomesticos", "Fastshop BR", "awin-feed"),
      ...Array.from({ length: 15 }, (_, i) => product("nk" + i, "Tenis Nike Air Max " + i, "Nike", "Calcados", "Nike BR", "awin-feed")),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "air fryer", { minResults: 1, top1Includes: "Air Fryer", mustNotBeTop1: "Tenis Nike" });
  }

  // ---- CASA: aspirador robô — frase em ordem invertida no catálogo ----
  console.log("\n[CASA] aspirador robô — frase em ordem invertida (\"Vacuum Cleaning Robot\") não pode ser eliminada");
  {
    const catalog = [
      product("rv1", "iRobot Roomba j7+ Self-Emptying Vacuum Cleaning Robot", "iRobot", "Eletrodomesticos", "eBay", "ebay"),
      product("rv2", "Robô Aspirador de Pó Electrolux Home-E", "Electrolux", "Eletrodomesticos", "Electrolux BR", "awin-feed"),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("ebay", "eBay", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "aspirador robo", { minResults: 2, mustContainSomewhere: "Roomba" });
  }

  // ---- HARDWARE: RAM não pode ser destruída por regras de SSD/GPU/CPU ----
  console.log("\n[HARDWARE] memória RAM — sem empilhamento de categoria (SSD/GPU/CPU não podem penalizar)");
  {
    const catalog = [
      product("ram1", "Memoria RAM DDR4 16GB Kingston Fury", "Kingston", "Hardware", "eBay", "ebay"),
      product("ssd1", "SSD NVMe 1TB Samsung 980 Pro", "Samsung", "Hardware", "eBay", "ebay"),
      product("gpu1", "Placa de Video RTX 4060 Asus", "Asus", "Hardware", "eBay", "ebay"),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("ebay", "eBay", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "memoria RAM", { minResults: 1, top1Includes: "RAM" });
  }

  // ---- HARDWARE: RTX 4060 real não pode ser classificado como mídia (bug real "rap" em "Graphics") ----
  console.log("\n[HARDWARE] RTX 4060 — categoria 'Graphics/Video Cards' não pode ser lida como mídia/música");
  {
    const catalog = [product("gpu2", "MSI GeForce RTX 4060 8GB GDDR6 VENTUS Graphics Card", "MSI", "Graphics/Video Cards", "eBay", "ebay")];
    const search = new SearchEngine({ active: () => [fakeConnector("ebay", "eBay", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "RTX 4060", { minResults: 1, top1Includes: "RTX 4060" });
  }

  // ---- ELETRÔNICOS: marca + tipo explícitos (tênis Nike não pode virar short) ----
  console.log("\n[MODA] tênis Nike — marca+tipo explícitos: short Nike não pode vencer");
  {
    const catalog = [
      product("tn1", "Tenis Nike Air Max SC Masculino", "Nike", "Calcados", "Nike BR", "awin-feed"),
      product("sh1", "Shorts Nike Dri-FIT Masculino", "Nike", "Vestuario", "Nike BR", "awin-feed"),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "tênis Nike", { minResults: 1, top1Includes: "Tenis", mustNotBeTop1: "Shorts" });
  }

  // ---- ELETRÔNICOS: celular Samsung não pode virar acessório ----
  console.log("\n[ELETRÔNICOS] celular Samsung — acessório com marca no título não pode vencer o celular real");
  {
    const catalog = [
      product("sam1", "Smartphone Samsung Galaxy A54 128GB", "Samsung", "Celulares", "Trocafy BR", "awin-feed"),
      product("acc1", "Capinha Para Samsung Galaxy A54 Transparente", "Samsung", "Acessorios", "Casas Bahia BR", "awin-feed"),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "celular Samsung", { minResults: 1, top1Includes: "Smartphone" });
  }

  // ---- BELEZA: perfume não pode ser destruído por descrição citando "protetor"/marcadores ----
  console.log("\n[BELEZA] perfume — produto real deve sobreviver");
  {
    const catalog = [product("pf1", "Perfume Dior Sauvage Eau de Parfum 100ml", "Dior", "Perfumaria", "Sephora BR", "awin-feed")];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "perfume", { minResults: 1, top1Includes: "Perfume" });
  }

  // ---- FASE 17: NÍVEL SEMÂNTICO — qualificador explícito não pode perder
  // pra preço/rating. Reproduz o padrão real de produção: candidato ERRADO
  // (sem o qualificador no título) é mais barato/popular que o CERTO. ----
  console.log("\n[FASE17] mouse gamer — qualificador 'gamer' não pode perder pra preço");
  {
    const catalog = [
      product("mg-cheap", "Mouse Maxprint Surface 1.200 DPI com fio, USB 2.0, Azul", "Maxprint", "Geral", "Efacil BR", "awin-feed", 13.9),
      product("mg-real", "Mouse Gamer Rgb Lehmox Gt-M4", "Lehmox", "Geral", "Efacil BR", "awin-feed", 89.9),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "mouse gamer", { minResults: 2, top1Includes: "Gamer" });
  }

  console.log("\n[FASE17] teclado mecânico — teclado de membrana não pode vencer");
  {
    const catalog = [
      product("tk-cheap", "Teclado Multilaser Standard Slim ABNT TC065 USB Preto", "Multilaser", "Geral", "Efacil BR", "awin-feed", 34.9),
      product("tk-real", "Teclado Mecânico Redragon Kumara K552 RGB", "Redragon", "Geral", "Efacil BR", "awin-feed", 199.9),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "teclado mecânico", { minResults: 2, top1Includes: "Mecânico" });
  }

  console.log("\n[FASE17] monitor gamer — aparelho de pressão arterial não pode vencer");
  {
    const catalog = [
      product("mn-wrong", "Monitor De Pressão Arterial Automático Omron De Braço", "Omron", "Geral", "Drogal BR", "awin-feed", 233.79),
      product("mn-real", "Monitor Gamer LG UltraGear 24 Full HD 144Hz", "LG", "Geral", "Casas Bahia BR", "awin-feed", 899.9),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "monitor gamer", { minResults: 2, top1Includes: "Gamer", mustNotBeTop1: "Pressão" });
  }

  console.log("\n[FASE17] máquina de lavar — hidrolavadora (verbo conjugado) não pode vencer");
  {
    const catalog = [
      product("ml-wrong", "Hidrolavadora Lavadora de Alta Presion Portatil Maquina Lava Carro", "Generic", "Geral", "eBay", "ebay", 120),
      product("ml-real", "Maquina de Lavar Roupas Brastemp 11kg", "Brastemp", "Geral", "Casas Bahia BR", "awin-feed", 1899),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", [catalog[1]]), fakeConnector("ebay", "eBay", [catalog[0]])] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "maquina de lavar", { minResults: 2, top1Includes: "Roupas" });
  }

  console.log("\n[FASE17] geladeira — pôster decorativo com a palavra no título não pode vencer");
  {
    const catalog = [
      product("gl-poster", "Geladeira Tsunami Framed Art Print Framed Wall Art Poster Canvas Print Picture", "Generic", "Wall Art", "eBay", "ebay", 105.99),
      product("gl-real", "Geladeira Electrolux Frost Free 240 Litros", "Electrolux", "Geral", "Efacil BR", "awin-feed", 2200),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", [catalog[1]]), fakeConnector("ebay", "eBay", [catalog[0]])] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "geladeira", { minResults: 1, top1Includes: "Electrolux", mustNotBeTop1: "Poster" });
  }

  console.log("\n[FASE17] robot vacuum — categoria eBay 'Accessories' de departamento não pode derrubar o produto real");
  {
    const p = product(
      "rv-real",
      "Roborock Qrevo Pro Robot Vacuum,7000Pa,Hot Water Mop Wahshing - Certified Refurb",
      "Roborock",
      "Home & Garden > Vacuum Cleaners & Floor Care Accessories",
      "eBay",
      "ebay",
      2500,
    );
    const search = new SearchEngine({ active: () => [fakeConnector("ebay", "eBay", [p])] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "robot vacuum", { minResults: 1, top1Includes: "Roborock" });
  }

  console.log("\n[FASE18] product role relacional — caixa/miniatura/demo só excluem quando a QUERY não pede");
  {
    const catalog = [
      product("ryzen-box", "AMD Ryzen CPU Boxes ( Read Description )", "AMD", "Geral", "eBay", "ebay", 78),
      product("ryzen-real", "AMD Ryzen 7 7800X3D Processor", "AMD", "Geral", "eBay", "ebay", 1500),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("ebay", "eBay", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "processador Ryzen", { minResults: 1, top1Includes: "Processor", mustNotBeTop1: "Boxes" });
    await runCase(service, "caixa para processador Ryzen", { minResults: 1, top1Includes: "Boxes" });
  }

  console.log("\n[FASE18] PC gamer — demo CD retrô não pode vencer PC real");
  {
    const catalog = [
      product("pcg-cd", "PC Gamer Demo CD - October 1998 - SiN Jagged Alliance 2", "Generic", "Geral", "eBay", "ebay", 15),
      product("pcg-real", "PC Gamer Ryzen 7 RTX 4060 16GB RAM 1TB SSD", "Generic", "Geral", "eBay", "ebay", 4500),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("ebay", "eBay", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "PC gamer", { minResults: 1, top1Includes: "RTX", mustNotBeTop1: "Demo CD" });
  }

  console.log("\n[FASE18] geladeira — miniatura colecionável não pode vencer o eletrodoméstico real");
  {
    const catalog = [
      product("gl-mini", "Mini Brands Mini Mini's Mini Geladeira Fill the Fridge", "Generic", "Toys", "eBay", "ebay", 25),
      product("gl-real", "Geladeira Electrolux Frost Free 240 Litros", "Electrolux", "Geral", "Efacil BR", "awin-feed", 2200),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", [catalog[1]]), fakeConnector("ebay", "eBay", [catalog[0]])] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "geladeira", { minResults: 1, top1Includes: "Electrolux", mustNotBeTop1: "Mini Brands" });
  }

  console.log("\n[FASE18] query canônica — 'máquina de lavar' e 'maquina de lavar' convergem na mesma intenção");
  {
    const catalog = [
      product("ml-wrong", "Hidrolavadora Lavadora de Alta Presion Portatil Maquina Lava Carro", "Generic", "Geral", "eBay", "ebay", 120),
      product("ml-real", "Maquina de Lavar Roupas Brastemp 11kg", "Brastemp", "Geral", "Casas Bahia BR", "awin-feed", 1899),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", [catalog[1]]), fakeConnector("ebay", "eBay", [catalog[0]])] } as any);
    const service1 = new DiscoveryService(intent, search, llm);
    const r1 = await service1.discover({ text: "máquina de lavar" });
    const service2 = new DiscoveryService(intent, search, llm);
    const r2 = await service2.discover({ text: "maquina de lavar" });
    check("[query canônica] 'máquina de lavar' e 'maquina de lavar' têm o mesmo keywords canônico", JSON.stringify(r1.intent.keywords) === JSON.stringify(r2.intent.keywords));
    check("[query canônica] mesmo top-1 nas duas grafias", (r1.results[0]?.product.title ?? "") === (r2.results[0]?.product.title ?? ""));
  }

  console.log("\n[RECONSTRUÇÃO] matriz adversarial — produto correto vence entre TODOS os papéis simultaneamente");
  {
    const catalog = [
      product("correct", "Capa Silicone Antichoque Compativel iPhone 13", "Generic", "Geral", "eBay", "ebay", 45),
      product("cheap-wrong", "Apple iPhone 12 64GB - Usado", "Apple", "Geral", "eBay", "ebay", 5),
      product("packaging", "Caixa Vazia Original Apple iPhone 13 ( Sem Aparelho )", "Apple", "Geral", "eBay", "ebay", 20),
      product("media", "Livro Como Escolher Seu iPhone - Guia Completo", "Generic", "Geral", "eBay", "ebay", 15),
      product("category-noise", "Screen Protector Kit", "Generic", "iPhone Accessories", "eBay", "ebay", 10),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("ebay", "eBay", catalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "capa para iphone 13", { minResults: 1, top1Includes: "Capa", mustNotBeTop1: "iPhone 12" });
  }

  console.log("\n[RECONSTRUÇÃO] produto principal não perde para acessório/embalagem/mídia/miniatura simultâneos");
  {
    const catalog = [
      product("correct", "Geladeira Electrolux Frost Free 240 Litros", "Electrolux", "Geral", "Efacil BR", "awin-feed", 2200),
      product("cheap-accessory", "Ima de Geladeira Decorativo Kit 6 Pecas", "Generic", "Geral", "eBay", "ebay", 8),
      product("media", "Livro Receitas Para Air Fryer e Geladeira", "Generic", "Books", "eBay", "ebay", 12),
      product("toy", "Mini Brands Mini Geladeira Miniatura Colecionavel", "Generic", "Toys", "eBay", "ebay", 6),
    ];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", [catalog[0]]), fakeConnector("ebay", "eBay", catalog.slice(1))] } as any);
    const service = new DiscoveryService(intent, search, llm);
    await runCase(service, "geladeira", { minResults: 1, top1Includes: "Electrolux", mustNotBeTop1: "Ima" });
  }

  // ---- Fonte múltipla: prova que 2 fontes convergem no mesmo pipeline ----
  console.log("\n[FONTES] AWIN + eBay simultâneos convergem no mesmo resultado final");
  {
    const awinCatalog = [product("aw1", "Notebook Gamer Acer Nitro RTX 4060", "Acer", "Notebooks", "Casas Bahia BR", "awin-feed")];
    const ebayCatalog = [product("eb1", "Dell Gaming Laptop RTX 4060 16GB RAM", "Dell", "Notebooks", "eBay", "ebay")];
    const search = new SearchEngine({ active: () => [fakeConnector("awin-feed", "AWIN", awinCatalog), fakeConnector("ebay", "eBay", ebayCatalog)] } as any);
    const service = new DiscoveryService(intent, search, llm);
    const r = await service.discover({ text: "notebook gamer" });
    check("[fontes] AWIN e eBay aparecem juntos no resultado final", r.sources.found["awin-feed"] > 0 && r.sources.found["ebay"] > 0);
  }

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main();
