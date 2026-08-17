/**
 * Testes · Fusion Buy Advisor Engine (Rule Advisor, plano gratuito)
 * 100% determinístico, sem IA — cobre os 5 exemplos exatos do Sprint.
 */
import { ruleAdvisor } from "../src/engines/advisor";
import type { PurchaseIntent } from "../src/engines/intent/types";
import type { Product } from "../src/engines/product-index/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function intent(over: Partial<PurchaseIntent> = {}): PurchaseIntent {
  return {
    rawText: "", keywords: [], category: null, brand: null, priceMax: null, priceMin: null,
    attributes: {}, goal: null, confidence: 0.7, source: "rules", model: null, color: null,
    gender: null, sport: null, use: null, features: [], restrictions: [], ...over,
  };
}

function prod(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    title: `Produto ${id}`,
    description: "",
    brand: { id: "b", name: "Marca", slug: "marca" },
    category: { id: "c", name: "Categoria", slug: "categoria" },
    imageUrl: "https://x/i.png",
    attributes: {},
    rating: 0,
    ratingCount: 0,
    popularity: 0,
    offers: [{ id: `${id}-o`, store: "Loja", connector: "seed", priceBRL: 100, url: "https://x/p", inStock: true, freeShipping: false, installments: null }],
    ...over,
  };
}

function run() {
  console.log("[1] 'notebook até 4000' -> cartões de recomendação (não checklist)");
  const notebooks: Product[] = [
    prod("n1", { title: "Notebook Acer Aspire i5 8GB SSD", category: { id: "c", name: "Notebooks", slug: "notebooks" }, rating: 4.2, ratingCount: 300, offers: [{ id: "o1", store: "Loja", connector: "seed", priceBRL: 2800, url: "https://x/1", inStock: true, freeShipping: false, installments: null }] }),
    prod("n2", { title: "Notebook Dell i9 32GB RTX bateria de longa duração", category: { id: "c", name: "Notebooks", slug: "notebooks" }, rating: 4.7, ratingCount: 500, offers: [{ id: "o2", store: "Loja", connector: "seed", priceBRL: 3900, url: "https://x/2", inStock: true, freeShipping: false, installments: null }] }),
    prod("n3", { title: "Notebook Lenovo básico", category: { id: "c", name: "Notebooks", slug: "notebooks" }, rating: 3.9, ratingCount: 50, offers: [{ id: "o3", store: "Loja", connector: "seed", priceBRL: 1900, url: "https://x/3", inStock: true, freeShipping: false, installments: null }] }),
  ];
  const notebookIntent = intent({ rawText: "notebook até 4000", keywords: ["notebook"], category: "Notebooks", priceMax: 4000 });
  const r1 = ruleAdvisor.evaluate(notebookIntent, notebooks);
  check("pacote notebook disparou", r1?.packId === "notebook");
  check("nenhum checklist (é cartão, não checklist)", r1?.checklist.length === 0);
  check("gerou ao menos 3 cartões reais (custo-benefício/avaliação/preço sempre têm sinal)", (r1?.cards.length ?? 0) >= 3);
  check("cartão 'melhor desempenho' aponta pro notebook com specs reais (i9/RTX/32gb)", r1?.cards.find((c) => c.id === "performance")?.productId === "n2");
  check("cartão 'melhor autonomia' aponta pro notebook com bateria mencionada", r1?.cards.find((c) => c.id === "battery")?.productId === "n2");
  check("cartão 'melhor preço' aponta pro mais barato real", r1?.cards.find((c) => c.id === "price")?.productId === "n3");

  console.log("\n[2] 'TV para PS5' -> checklist HDMI2.1/120Hz/VRR/ALLM + destaque OLED/MiniLED");
  const tvs: Product[] = [
    prod("t1", { title: "TV LG OLED 55 polegadas 4K", category: { id: "c", name: "TVs", slug: "tvs" } }),
    prod("t2", { title: "TV Samsung MiniLED 65 polegadas", category: { id: "c", name: "TVs", slug: "tvs" } }),
    prod("t3", { title: "TV comum sem tecnologia especial", category: { id: "c", name: "TVs", slug: "tvs" } }),
  ];
  const tvIntent = intent({ rawText: "TV para PS5", keywords: ["tv", "ps5"], category: "TVs", use: "jogos" });
  const r2 = ruleAdvisor.evaluate(tvIntent, tvs);
  check("pacote tv-console disparou", r2?.packId === "tv-console");
  check("checklist tem os 4 itens", r2?.checklist.map((c) => c.label).join("|") === "HDMI 2.1|120Hz|VRR (taxa de atualização variável)|ALLM (modo de baixa latência automático)");
  check("destaque OLED aponta pro produto certo", r2?.highlights.find((h) => h.label === "OLED")?.productIds.join(",") === "t1");
  check("destaque MiniLED aponta pro produto certo", r2?.highlights.find((h) => h.label === "MiniLED")?.productIds.join(",") === "t2");
  check("TV sem contexto de console NÃO dispara o pacote", ruleAdvisor.evaluate(intent({ rawText: "tv 55 polegadas", category: "TVs" }), tvs)?.packId !== "tv-console");

  console.log("\n[3] 'SSD para jogos' -> checklist NVMe/PCIe4.0/1TB/velocidade");
  const ssdIntent = intent({ rawText: "SSD para jogos", keywords: ["ssd"], category: "Armazenamento", use: "jogos" });
  const r3 = ruleAdvisor.evaluate(ssdIntent, [prod("s1", { title: "SSD Kingston 1TB NVMe" })]);
  check("pacote ssd disparou", r3?.packId === "ssd");
  check("checklist tem os 4 itens certos", r3?.checklist.map((c) => c.label).join("|") === "NVMe|PCIe 4.0|mínimo 1TB|boa velocidade de leitura/gravação");

  console.log("\n[4] 'Notebook para programação' -> checklist 16GB/SSD/i5-Ryzen5+");
  const devIntent = intent({ rawText: "notebook para programação", keywords: ["notebook"], category: "Notebooks", use: "programação" });
  const r4 = ruleAdvisor.evaluate(devIntent, notebooks);
  check("pacote notebook disparou", r4?.packId === "notebook");
  check("é checklist (não cartões) por causa do uso específico", r4?.cards.length === 0 && (r4?.checklist.length ?? 0) === 3);
  check("checklist certo", r4?.checklist.map((c) => c.label).join("|") === "mínimo 16GB de RAM|SSD (não HD)|processador i5/Ryzen 5 ou superior");

  // Achado real em produção: o Intent Engine popula intent.goal (não
  // intent.use) pra "notebook para X" — sem checar goal, isso virava cartão
  // em vez de checklist. Cobre exatamente o caso que quebrou.
  const devIntentGoalOnly = intent({ rawText: "notebook para programação", keywords: ["notebook", "programação"], category: "Notebooks", goal: "programação", use: null });
  const r4b = ruleAdvisor.evaluate(devIntentGoalOnly, notebooks);
  check("mesmo com use=null, goal='programação' ainda gera checklist (não cartões)", r4b?.cards.length === 0 && (r4b?.checklist.length ?? 0) === 3);

  console.log("\n[5] 'Cadeira gamer' -> checklist ajuste lombar/braços/reclinação/peso");
  const chairIntent = intent({ rawText: "cadeira gamer", keywords: ["cadeira", "gamer"], category: "Móveis" });
  const r5 = ruleAdvisor.evaluate(chairIntent, [prod("c1", { title: "Cadeira Gamer DXRacer" })]);
  check("pacote gaming-chair disparou", r5?.packId === "gaming-chair");
  check("checklist certo", r5?.checklist.map((c) => c.label).join("|") === "ajuste lombar|ajuste de braços|reclinação|peso suportado");

  console.log("\n[6] Buscas sem nenhum pacote aplicável -> null, honesto (nunca força um pacote errado)");
  check("'camiseta polo' não dispara nenhum pacote", ruleAdvisor.evaluate(intent({ rawText: "camiseta polo", category: "Roupas" }), []) === null);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
