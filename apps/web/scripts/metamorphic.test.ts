/**
 * Testes de metamorfismo (Reconstrução final do núcleo de busca)
 * Não testam "há resultado" — comparam o CONJUNTO/ORDEM de IDs de resultado
 * entre variações que deveriam ser semanticamente equivalentes.
 */
import { IntentEngine } from "../src/engines/intent/intent-engine";
import { SearchEngine } from "../src/engines/search/search-engine";
import { DiscoveryService } from "../src/services/discovery-service";
import { canonicalTokens } from "../src/engines/query/tokenizer";
import type { Product } from "../src/engines/product-index/types";
import type { ProductQuery } from "../src/engines/product-index/repository";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function product(id: string, title: string): Product {
  return {
    id, title, description: title,
    brand: { id: "b", name: "Generic", slug: "generic" },
    category: { id: "c", name: "Geral", slug: "geral" },
    imageUrl: "x", attributes: {}, rating: 4.5, ratingCount: 10, popularity: 50,
    offers: [{ id: id + "-o", store: "eBay", connector: "ebay", priceBRL: 500, url: "https://ebay.test/" + id, inStock: true, freeShipping: false, installments: null }],
  } as any;
}

function fakeConnector(catalog: Product[]) {
  return {
    id: "ebay", label: "eBay", isConfigured: () => true,
    async search(query: ProductQuery): Promise<Product[]> {
      const terms = [...(query.keywords ?? []), query.brand ?? ""].filter(Boolean).map((t) => t.toLowerCase());
      if (terms.length === 0) return catalog;
      return catalog.filter((p) => terms.some((t) => (p.title + " " + p.brand.name + " " + p.category.name).toLowerCase().includes(t)));
    },
  };
}

async function idsFor(catalog: Product[], text: string): Promise<string[]> {
  const llm = { available: false, interpret: async () => null, summarize: async () => null, analyzeImage: async () => null } as any;
  const intent = new IntentEngine(llm);
  const search = new SearchEngine({ active: () => [fakeConnector(catalog)] } as any);
  const service = new DiscoveryService(intent, search, llm);
  const r = await service.discover({ text });
  return r.results.map((x) => x.product.id);
}

async function checkEquivalent(name: string, catalog: Product[], variants: string[]) {
  const results = await Promise.all(variants.map((v) => idsFor(catalog, v)));
  const baseline = JSON.stringify(results[0]);
  const allEqual = results.every((r) => JSON.stringify(r) === baseline);
  console.log(`  [${name}] ${variants.map((v, i) => `"${v}"->[${results[i].join(",")}]`).join(" | ")}`);
  check(`[metamorfismo] ${name}: mesmo conjunto/ordem em todas as variações`, allEqual);
}

async function main() {
  console.log("\n[1] Case-insensitividade e acento — 'máquina de lavar' family");
  {
    const catalog = [
      product("ml1", "Maquina de Lavar Roupas Brastemp 11kg"),
      product("ml2", "Hidrolavadora Alta Pressao"),
    ];
    await checkEquivalent("máquina de lavar (case/acento)", catalog, [
      "máquina de lavar", "maquina de lavar", "Máquina de Lavar", "MAQUINA DE LAVAR",
    ]);
  }

  console.log("\n[2] RTX 4060 — colado vs espaçado vs minúsculo");
  {
    const catalog = [
      product("gpu1", "Zotac RTX 4060 Twin Edge 8GB GDDR6 Graphics Card"),
      product("gpu2", "RTX 4070 Gaming Graphics Card GDDR6X"),
    ];
    await checkEquivalent("RTX 4060 (formatação)", catalog, ["RTX 4060", "RTX4060", "rtx 4060"]);
  }

  console.log("\n[3] iPhone 15 vs iPhone 13 — modelo precisa ser distinguido (não-equivalência)");
  {
    const catalog = [
      product("ip15", "Apple iPhone 15 128GB"),
      product("ip13", "Apple iPhone 13 128GB"),
    ];
    const r15 = await idsFor(catalog, "iPhone 15");
    const r13 = await idsFor(catalog, "iPhone 13");
    check("[metamorfismo] iPhone 15 top-1 é o 15, não o 13", r15[0] === "ip15");
    check("[metamorfismo] iPhone 13 top-1 é o 13, não o 15", r13[0] === "ip13");
  }

  console.log("\n[4] mouse gamer / gaming mouse — equivalência PT/EN");
  {
    const catalog = [
      product("mg1", "Mouse Gamer RGB Redragon"),
      product("mg2", "Mouse Comum Sem Fio Basico"),
    ];
    const rPt = await idsFor(catalog, "mouse gamer");
    const rEn = await idsFor(catalog, "gaming mouse");
    check("[metamorfismo] 'mouse gamer' top-1 é o gamer", rPt[0] === "mg1");
    check("[metamorfismo] 'gaming mouse' top-1 também é o gamer (equivalência PT/EN)", rEn[0] === "mg1");
  }

  console.log("\n[5] película/pelicula — invariância de acento não pode trocar o objeto vencedor (Fase 5)");
  {
    const catalog = [
      product("case", "Capa Silicone iPhone"),
      product("film", "Pelicula iPhone Vidro Temperado"),
    ];
    await checkEquivalent("película iPhone (acento)", catalog, ["película iPhone", "pelicula iPhone", "PELÍCULA IPHONE"]);
  }

  console.log("\n[6] máquina de lavar / maquina de lavar — mesmo conjunto (Fase 5)");
  {
    const catalog = [
      product("washer", "Maquina de Lavar Roupas Brastemp 11kg"),
      product("pressure", "Hidrolavadora Lavadora de Alta Presion Portatil"),
    ];
    await checkEquivalent("máquina de lavar (acento)", catalog, ["máquina de lavar", "maquina de lavar", "Máquina De Lavar"]);
  }

  console.log("\n[7] iPhone 16 — maiúsculas/minúsculas não podem mudar o vencedor (Fase 6)");
  {
    const catalog = [
      product("phone", "Apple iPhone 16 Pro 256GB"),
      product("part", "OEM For Apple iPhone 16 Pro Back Camera Rear Camera"),
    ];
    await checkEquivalent("iPhone 16 (caixa)", catalog, ["iPhone 16", "IPHONE 16", "iphone 16"]);
  }

  console.log("\n[8] RTX 4060 com hífen — variante de formatação já suportada (Fase 6)");
  {
    const catalog = [product("gpu", "Zotac RTX 4060 Twin Edge 8GB GDDR6 Graphics Card")];
    await checkEquivalent("RTX 4060 (hífen)", catalog, ["RTX 4060", "RTX4060", "RTX-4060"]);
  }

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main();
