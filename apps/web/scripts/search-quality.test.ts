import { validateResults } from "../src/engines/search-quality";
import { evaluateProductIntent, getIntentBlacklistCount } from "../src/engines/search-quality/product-intent-filter";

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

function product(title: string, categoryName = "Video Games & Consoles", brandName = "Sony") {
  return {
    id: title,
    title,
    description: title,
    brand: { id: "b", name: brandName, slug: brandName.toLowerCase() },
    category: { id: "c", name: categoryName, slug: categoryName.toLowerCase().replace(/\s+/g, "-") },
    imageUrl: "https://example.com/image.jpg",
    attributes: {},
    rating: 4.6,
    ratingCount: 320,
    popularity: 90,
    offers: [{ id: `${title}-offer`, store: "Store", connector: "seed", priceBRL: 1000, url: "https://store.test/product", inStock: true, freeShipping: false, installments: null }],
  } as any;
}

console.log("\n[0] Blacklist global");
check("blacklist multilíngue tem centenas de termos", getIntentBlacklistCount() >= 180);

console.log("\n[1] Anti-acessório para console");
{
  const results = validateResults(
    { category: "games" as any, brand: "sony", text: "sony playstation 5 console" },
    [
      product("Sony PlayStation 5 Console Slim 1TB"),
      product("Sony PlayStation 5 Motherboard EDM-033 with Daughterboard, Parts Only"),
      product("Sony DualSense Wireless Controller for PS5"),
      product("NEW Sony Playstation 5 Slim Ultra Disc Drive HD Blu-ray Player CFI-ZDD1"),
    ],
  );

  check("mantém o console principal", results.kept.some((p) => p.title.includes("Console Slim")));
  check("descarta motherboard parts only", results.discarded.some((d) => d.product.title.includes("Motherboard") && d.reason === "accessory_not_main"));
  check("descarta controller quando o pedido é console", results.discarded.some((d) => d.product.title.includes("DualSense") && d.reason === "accessory_not_main"));
  check("descarta disc drive/blu-ray player quando o pedido é console", results.discarded.some((d) => d.product.title.includes("Disc Drive") && d.reason === "accessory_not_main"));
}

console.log("\n[2] Notebook não vira papelaria");
{
  const results = validateResults(
    { category: "notebook" as any, brand: "dell", text: "notebook dell" },
    [
      product("Dell Latitude 7400 Laptop 14 16GB 512GB SSD", "PC Laptops & Netbooks", "Dell"),
      product("Notebook Set Journal Planner Premium", "Paper & Notebooks", "Stationery"),
      product("Carnet Dell Executive Notebook", "Office Supplies", "Dell"),
      product("Dell Laptop Sleeve 14 Neoprene Case", "Laptop Cases", "Dell"),
    ],
  );
  check("mantém notebook real", results.kept.some((p) => p.title.includes("Latitude 7400")));
  check("descarta notebook de papelaria", results.discarded.some((d) => d.product.title.includes("Notebook Set") && d.reason === "intent_mismatch"));
  check("descarta carnet/caderno", results.discarded.some((d) => d.product.title.includes("Carnet") && d.reason === "intent_mismatch"));
  check("descarta sleeve/case", results.discarded.some((d) => d.product.title.includes("Sleeve") && d.reason === "accessory_not_main"));
}

console.log("\n[3] SSD não vira cabo nem case");
{
  const results = validateResults(
    { category: "hardware" as any, brand: "kingston", text: "ssd kingston nv2 1tb" },
    [
      product("Kingston NV2 1TB NVMe SSD PCIe 4.0", "Internal Solid State Drives", "Kingston"),
      product("Kingston SSD USB-C Enclosure Case", "Drive Cases", "Kingston"),
      product("Kingston NVMe Heatsink for SSD", "Computer Heat Sinks", "Kingston"),
      product("USB Cable for External SSD", "USB Cables", "Generic"),
    ],
  );
  check("mantém SSD real", results.kept.some((p) => p.title.includes("NV2 1TB")));
  check("descarta enclosure", results.discarded.some((d) => d.product.title.includes("Enclosure") && d.reason === "accessory_not_main"));
  check("descarta heatsink", results.discarded.some((d) => d.product.title.includes("Heatsink")));
  check("descarta cabo", results.discarded.some((d) => d.product.title.includes("USB Cable")));
}

console.log("\n[4] Celular não vira capinha");
{
  const results = validateResults(
    { category: "celular" as any, brand: "apple", text: "iphone 16 pro" },
    [
      product("Apple iPhone 16 Pro 256GB Titanium", "Cell Phones & Smartphones", "Apple"),
      product("iPhone 16 Pro Silicone Case", "Cases, Covers & Skins", "Apple"),
      product("Screen Protector for iPhone 16 Pro", "Screen Protectors", "Generic"),
      product("USB-C Charger for iPhone 16 Pro", "Chargers & Cradles", "Generic"),
    ],
  );
  check("mantém iPhone real", results.kept.some((p) => p.title.includes("iPhone 16 Pro 256GB")));
  check("descarta capinha", results.discarded.some((d) => d.product.title.includes("Silicone Case")));
  check("descarta película", results.discarded.some((d) => d.product.title.includes("Screen Protector")));
  check("descarta carregador", results.discarded.some((d) => d.product.title.includes("USB-C Charger")));
}

console.log("\n[5] Consulta específica exige match específico");
{
  const exact = evaluateProductIntent(
    { category: "notebook" as any, brand: "dell", text: "dell latitude 7400" },
    product("Dell Latitude 7400 Laptop 14 16GB 512GB SSD", "PC Laptops & Netbooks", "Dell"),
  );
  const generic = evaluateProductIntent(
    { category: "notebook" as any, brand: "dell", text: "dell latitude 7400" },
    product("Dell Inspiron 15 Laptop 16GB 512GB SSD", "PC Laptops & Netbooks", "Dell"),
  );
  check("produto exato passa com score alto", exact.keep && exact.score >= 70);
  check("produto sem token específico é descartado", !generic.keep && generic.reason === "intent_mismatch");
}

console.log("\n[6] Acessório explícito continua permitido");
{
  const results = validateResults(
    { category: "notebook" as any, brand: "dell", text: "capa para notebook dell 14" },
    [
      product("Dell Laptop Sleeve 14 Neoprene Case", "Laptop Cases", "Dell"),
      product("Dell Latitude 7400 Laptop 14 16GB 512GB SSD", "PC Laptops & Netbooks", "Dell"),
    ],
  );
  check("mantém capa quando o usuário pediu capa", results.kept.some((p) => p.title.includes("Sleeve")));
}

console.log("\n[7] PlayStation não vira acessório em primeiro");
{
  const ps5Main = evaluateProductIntent(
    { category: "games" as any, brand: "sony", text: "playstation 5" },
    product("Sony PlayStation 5 Console Slim 1TB", "Video Game Consoles", "Sony"),
  );
  const ps5Accessory = evaluateProductIntent(
    { category: "games" as any, brand: "sony", text: "playstation 5" },
    product("Sony PlayStation 5 Skin Cover Bundle", "Accessories", "Sony"),
  );
  check("console real recebe score superior", ps5Main.score > ps5Accessory.score);
  check("skin cover é descartado", !ps5Accessory.keep);
}

console.log("\n[8] Console não vira jogo");
{
  const ps5Game = evaluateProductIntent(
    { category: "games" as any, brand: "sony", text: "playstation 5" },
    product("FIFA 23 - Sony PlayStation 5 (Brand New/Sealed)", "Video Games", "Sony"),
  );
  check("jogo de PS5 é descartado para busca de console", !ps5Game.keep && ps5Game.reason === "intent_mismatch");
}

console.log("\n[9] Drone não vira camera genérica");
{
  const results = validateResults(
    { category: "drone" as any, brand: "dji", text: "drone dji" },
    [
      product("DJI Mini 4K Camera Drone with 4K UHD Camera", "Camera Drones", "DJI"),
      product("DJI Mavic 4 Pro Intelligent Flight Battery", "Drone Batteries", "DJI"),
    ],
  );
  check("mantém drone real em categoria ambígua", results.kept.some((p) => p.title.includes("Mini 4K Camera Drone")));
  check("descarta bateria de drone", results.discarded.some((d) => d.product.title.includes("Battery") && d.reason === "accessory_not_main"));
}

console.log("\n[10] Regressão AWIN — 'tênis Nike' não pode escolher 'Shorts Nike' (bug real de produção)");
{
  for (const text of ["tênis Nike", "tenis nike", "Nike tênis", "Nike tenis"]) {
    const results = validateResults(
      { category: "calcados" as any, brand: "Nike", text },
      [
        product("Tênis Nike Air Max SC Masculino", "Calçados Esportivos", "Nike"),
        product("Shorts Nike Dri-FIT Park 3 Masculino", "Vestuário Esportivo", "Nike"),
      ],
    );
    check(`[${text}] mantém o tênis Nike real`, results.kept.some((p) => p.title.includes("Tênis Nike")));
    check(`[${text}] descarta o short Nike (mesma marca, tipo errado)`, results.discarded.some((d) => d.product.title.includes("Shorts") && d.reason === "intent_mismatch"));
  }
}

console.log("\n[11] Regressão AWIN — 'celular Samsung' não pode escolher lente/acessório (bug real de produção)");
{
  for (const text of ["celular Samsung", "Samsung celular"]) {
    const results = validateResults(
      { category: "celular" as any, brand: "Samsung", text },
      [
        product("Samsung Galaxy S24 128GB", "Celulares", "Samsung"),
        product("Lentes Para Câmera Telefone Objetivo De Ângulo Celular Para Iphone Samsung", "Acessórios", "Samsung"),
      ],
    );
    check(`[${text}] mantém o Galaxy real`, results.kept.some((p) => p.title.includes("Galaxy")));
    check(`[${text}] descarta a lente/acessório (frase 'para X' em português)`, results.discarded.some((d) => d.product.title.includes("Lentes")));
  }
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
if (failed > 0) process.exit(1);
