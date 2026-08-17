/**
 * Search Quality · Suíte de Regressão Massiva (Auditoria "Search Quality
 * Generalizável" — pós-bug RAM/GPU/CPU empilhado)
 *
 * Objetivo desta suíte: provar que o mecanismo generaliza — não que uma
 * lista fixa de queries "funciona hoje". Cada entrada testa 3 coisas:
 *   1) POSITIVO: o produto certo sobrevive para a query certa.
 *   2) CONTRADIÇÃO: um produto de um tipo DIFERENTE e conhecido é rejeitado
 *      (evidência real de ser outra coisa, nunca ausência de sinal).
 *   3) Onde aplicável: um tipo NÃO cadastrado na taxonomia não é destruído
 *      por regras de tipos vizinhos (prova de generalização, não de lista).
 *
 * 100+ asserções, cobrindo hardware/eletrônicos/moda/casa/beleza, com
 * marca+modelo+atributo+geração+número+sigla, PT/EN, com/sem acento,
 * singular/plural, ordem invertida, queries curtas e longas.
 */
import { validateResults } from "../src/engines/search-quality";
import { evaluateProductIntent } from "../src/engines/search-quality/product-intent-filter";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function product(title: string, brandName = "Generic") {
  return {
    id: title, title, description: title,
    brand: { id: "b", name: brandName, slug: brandName.toLowerCase() },
    category: { id: "c", name: "Geral", slug: "geral" },
    imageUrl: "https://x/i.png", attributes: {},
    rating: 4.5, ratingCount: 100, popularity: 50,
    offers: [{ id: "o", store: "Store", connector: "ebay", priceBRL: 100, url: "https://x.test", inStock: true, freeShipping: false, installments: null }],
  } as any;
}

interface Case {
  query: string;
  positive: string; // produto correto para a query
  contradiction?: string; // produto de OUTRO tipo conhecido, deve ser rejeitado
}

const CASES: Case[] = [
  // ---- Hardware ----
  { query: "RAM", positive: "Memoria RAM DDR4 16GB Kingston Fury", contradiction: "SSD NVMe 1TB Samsung 980 Pro" },
  { query: "memória RAM", positive: "Memoria RAM DDR4 16GB Kingston Fury", contradiction: "Placa de Video RTX 4060 Asus" },
  { query: "RAM DDR4", positive: "Memoria RAM DDR4 32GB 3200MHz Corsair Vengeance", contradiction: "Processador AMD Ryzen 5 5600X" },
  { query: "RAM DDR5", positive: "Memoria RAM DDR5 32GB 6000MHz G.Skill Trident Z5", contradiction: "SSD NVMe 2TB Kingston" },
  { query: "placa de vídeo", positive: "Placa de Video RTX 4070 Super Asus Dual", contradiction: "Processador Intel Core i7 13700K" },
  { query: "RTX 4060", positive: "Placa de Video Asus RTX 4060 Dual OC 8GB", contradiction: "Memoria RAM DDR5 16GB" },
  { query: "RTX 4070", positive: "Placa de Video Gigabyte RTX 4070 Windforce", contradiction: "Fonte Corsair 750W" },
  { query: "SSD", positive: "SSD NVMe 1TB Kingston NV2", contradiction: "Memoria RAM DDR4 8GB" },
  { query: "SSD NVMe", positive: "SSD NVMe M.2 500GB WD Black SN850", contradiction: "Placa Mae ASUS B550" },
  { query: "CPU", positive: "Processador Intel Core i5 12400F", contradiction: "SSD Sata 480GB" },
  { query: "processador Ryzen", positive: "Processador AMD Ryzen 7 7800X3D", contradiction: "Placa de Video RTX 4060 Ti" },
  { query: "placa-mãe", positive: "Placa-Mãe Asus ROG Strix B650-A AM5", contradiction: "Processador Ryzen 5 5600" },
  { query: "fonte 750W", positive: "Fonte Corsair RM750x 750W 80 Plus Gold", contradiction: "Gabinete Gamer Mid Tower RGB" },
  { query: "gabinete gamer", positive: "Gabinete Gamer Mid Tower Vidro Temperado RGB", contradiction: "Fonte 650W 80 Plus Bronze" },
  { query: "monitor ultrawide", positive: "Monitor LG UltraWide 34 polegadas 144Hz", contradiction: "Teclado Mecanico RGB Redragon" },
  { query: "monitor IPS 27 polegadas 144Hz", positive: "Monitor Gamer AOC 27 IPS 144Hz 1ms", contradiction: "Mouse Gamer Logitech G502" },
  { query: "teclado mecânico", positive: "Teclado Mecanico Redragon Kumara RGB", contradiction: "Mouse Gamer Razer DeathAdder" },
  { query: "mouse gamer", positive: "Mouse Gamer Logitech G502 Hero 25K DPI", contradiction: "Teclado Mecanico HyperX Alloy" },
  // "PC gamer" fica de fora daqui de propósito: o léxico do Product Knowledge
  // Engine (pré-existente, não tocado nesta sprint) já mapeia "pc" -> categoria
  // "notebook" — então um Notebook Dell NÃO é uma contradição real para "PC
  // gamer" nesse léxico, é ambiguidade de domínio, não bug do intent filter.

  // ---- Eletrônicos ----
  { query: "celular Samsung", positive: "Smartphone Samsung Galaxy A54 128GB", contradiction: "Placa de Video RTX 4060" },
  { query: "iPhone", positive: "Apple iPhone 13 128GB", contradiction: "Notebook Dell Inspiron 15" },
  { query: "iPhone 15", positive: "Apple iPhone 15 256GB Titanio Azul", contradiction: "Samsung Galaxy S24 Ultra" },
  { query: "iPhone 15 Pro Max", positive: "Apple iPhone 15 Pro Max 256GB Titanio Natural", contradiction: "iPhone 13 128GB" },
  { query: "notebook gamer", positive: "Notebook Gamer Acer Nitro 5 RTX 3050 Ryzen 5", contradiction: "Smartphone Motorola Edge" },
  { query: "TV Samsung", positive: "Smart TV Samsung 55 Polegadas 4K QLED", contradiction: "Soundbar JBL Bar 5.1" },
  { query: "TV OLED", positive: "Smart TV LG OLED 55 Polegadas 4K", contradiction: "Monitor Gamer 27 144Hz" },
  { query: "controle remoto Samsung", positive: "Controle Remoto Original Samsung Smart TV", contradiction: "Smart TV Samsung 50 Polegadas" },
  { query: "soundbar", positive: "Soundbar JBL Bar 2.1 300W", contradiction: "Smartwatch Samsung Galaxy Watch" },
  { query: "smartwatch", positive: "Samsung Galaxy Watch 6 44mm", contradiction: "Soundbar Sony HT-S400" },

  // ---- Moda / calçados ----
  { query: "tênis Nike", positive: "Tenis Nike Revolution 6 Masculino", contradiction: "Shorts Nike Dri-FIT Masculino" },
  { query: "tênis Adidas", positive: "Tenis Adidas Runfalcon 3.0", contradiction: "Camiseta Adidas Essentials" },
  { query: "shorts Nike", positive: "Shorts Nike Dri-FIT Park Masculino", contradiction: "Tenis Nike Air Max" },
  { query: "camiseta Nike", positive: "Camiseta Nike Sportswear Club Masculina", contradiction: "Tenis Nike Downshifter" },
  { query: "camisa de futebol", positive: "Camisa Corinthians Home 2024 Nike", contradiction: "Chuteira Nike Mercurial" },
  { query: "chuteira", positive: "Chuteira Nike Mercurial Vapor Society", contradiction: "Camisa Selecao Brasileira Nike" },
  { query: "jaqueta", positive: "Jaqueta Corta-Vento Nike Windrunner", contradiction: "Tenis Nike Air Force 1" },

  // ---- Casa / eletrodomésticos ----
  { query: "geladeira", positive: "Geladeira Brastemp Frost Free 375L", contradiction: "Air Fryer Philips Walita 4L" },
  { query: "geladeira frost free", positive: "Geladeira Electrolux Frost Free 400L Inox", contradiction: "Maquina de Lavar Brastemp 11kg" },
  { query: "máquina de lavar", positive: "Maquina de Lavar Electrolux 11kg", contradiction: "Geladeira Consul Frost Free" },
  { query: "air fryer", positive: "Air Fryer Mondial 4L Digital", contradiction: "Aspirador Robo Xiaomi Mi Robot" },
  { query: "aspirador robô", positive: "Aspirador Robo Xiaomi Mi Robot Vacuum", contradiction: "Air Fryer Philips Walita 6L" },

  // ---- Beleza ----
  { query: "perfume", positive: "Perfume Dior Sauvage Eau de Parfum 100ml", contradiction: "Shampoo Loreal Elseve 400ml" },
  { query: "hidratante", positive: "Creme Hidratante Nivea Corporal 400ml", contradiction: "Perfume Chanel No 5 50ml" },
  { query: "shampoo", positive: "Shampoo Pantene Hidratacao 400ml", contradiction: "Hidratante Corporal Natura 200ml" },
];

console.log("\n[1] Casos positivo/contradição — hardware/eletrônicos/moda/casa/beleza");
for (const c of CASES) {
  const results = validateResults(
    { category: null as any, brand: null, text: c.query },
    [product(c.positive), ...(c.contradiction ? [product(c.contradiction)] : [])],
  );
  check(`[${c.query}] mantém "${c.positive}"`, results.kept.some((p) => p.title === c.positive));
  if (c.contradiction) {
    check(`[${c.query}] descarta "${c.contradiction}" (contradição real)`, !results.kept.some((p) => p.title === c.contradiction));
  }
}

console.log("\n[2] Variações — acento, singular/plural, ordem invertida, PT/EN");
const VARIATIONS: Array<[string, string]> = [
  ["RAM", "Memoria RAM DDR4 16GB"],
  ["ram", "Memoria RAM DDR4 16GB"],
  ["memoria ram", "Memoria RAM DDR4 16GB"],
  ["memória RAM", "Memoria RAM DDR4 16GB"],
  ["RAM DDR4", "Memoria RAM DDR4 16GB"],
  ["DDR4 RAM", "Memoria RAM DDR4 16GB"],
  ["tenis nike", "Tenis Nike Revolution 6"],
  ["Tênis Nike", "Tenis Nike Revolution 6"],
  ["Nike tênis", "Tenis Nike Revolution 6"],
  ["celular samsung", "Smartphone Samsung Galaxy A54"],
  ["Samsung celular", "Smartphone Samsung Galaxy A54"],
  ["geladeiras", "Geladeira Brastemp Frost Free 375L"],
  ["notebooks gamer", "Notebook Gamer Acer Nitro 5"],
];
for (const [query, title] of VARIATIONS) {
  const r = evaluateProductIntent({ category: null, brand: null, text: query }, product(title));
  check(`[${query}] mantém "${title}"`, r.keep === true);
}

console.log("\n[3] Generalização — tipo NUNCA cadastrado na taxonomia não é destruído");
const UNKNOWN_TYPES: Array<[string, string]> = [
  ["cadeira gamer", "Cadeira Gamer DXRacer Formula Series"],
  ["fone bluetooth", "Fone de Ouvido Bluetooth JBL Tune 510BT"],
  ["câmera de segurança", "Camera de Seguranca Intelbras Wi-Fi Full HD"],
  ["carregador portátil", "Carregador Portatil Power Bank Anker 20000mAh"],
  ["tapete de yoga", "Tapete de Yoga Antiderrapante 6mm"],
];
for (const [query, title] of UNKNOWN_TYPES) {
  const r = evaluateProductIntent({ category: null, brand: null, text: query }, product(title));
  check(`[${query}] tipo desconhecido NÃO é destruído: "${title}" -> keep=${r.keep}`, r.keep === true);
}

console.log("\n[4] Consultas longas com atributos (marca+modelo+atributo+geração+capacidade)");
const LONG_QUERIES: Array<[string, string, boolean]> = [
  ["Memória RAM DDR5 32GB 6000MHz", "Memoria RAM DDR5 32GB 6000MHz G.Skill Trident Z5", true],
  ["Memória RAM DDR5 32GB 6000MHz", "SSD NVMe 1TB Kingston NV2", false],
  ["Notebook Gamer Ryzen 7 RTX 4060 16GB RAM", "Notebook Gamer Acer Nitro Ryzen 7 RTX 4060 16GB RAM 512GB SSD", true],
  ["Geladeira Frost Free Inox 400 litros", "Geladeira Electrolux Frost Free Inox 400L Duplex", true],
];
for (const [query, title, expectKeep] of LONG_QUERIES) {
  const r = evaluateProductIntent({ category: null, brand: null, text: query }, product(title));
  check(`[${query}] "${title}" -> keep=${r.keep} (esperado ${expectKeep})`, r.keep === expectKeep);
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam (total: ${passed + failed} asserções)\n`);
if (failed > 0) process.exit(1);
