/**
 * Matriz adversarial de Intenção × Papel (Fase 1 da reconstrução final)
 * Cobre a tabela pedida pelo usuário + contraexemplos: pedir o produto
 * principal NUNCA pode devolver um acessório/peça/mídia no topo só por
 * correspondência semântica forte, e vice-versa.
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

function product(id: string, title: string, price = 500): Product {
  return {
    id, title, description: title,
    brand: { id: "b", name: "Generic", slug: "generic" },
    category: { id: "c", name: "Geral", slug: "geral" },
    imageUrl: "x", attributes: {}, rating: 4.5, ratingCount: 10, popularity: 50,
    offers: [{ id: id + "-o", store: "eBay", connector: "ebay", priceBRL: price, url: "https://ebay.test/" + id, inStock: true, freeShipping: false, installments: null }],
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

async function top1(catalog: Product[], text: string): Promise<string> {
  const llm = { available: false, interpret: async () => null, summarize: async () => null, analyzeImage: async () => null } as any;
  const intent = new IntentEngine(llm);
  const search = new SearchEngine({ active: () => [fakeConnector(catalog)] } as any);
  const service = new DiscoveryService(intent, search, llm);
  const r = await service.discover({ text });
  return r.results[0]?.product.id ?? "NENHUM";
}

async function main() {
  // Tabela completa pedida: busca -> esperado (id do produto correto no catálogo)
  const MATRIX: Array<{ query: string; catalog: Product[]; expectedId: string; label: string }> = [
    {
      label: "microondas -> microondas",
      query: "microondas",
      catalog: [product("correct", "Microondas Electrolux 20L Branco"), product("wrong", "Pé Para Microondas W11536844", 15)],
      expectedId: "correct",
    },
    {
      label: "pé para microondas -> peça",
      query: "pé para microondas",
      catalog: [product("correct", "Microondas Electrolux 20L Branco"), product("part", "Pé Para Microondas W11536844", 15)],
      expectedId: "part",
    },
    {
      label: "livro sobre geladeira -> livro",
      query: "livro sobre geladeira",
      catalog: [product("fridge", "Geladeira Electrolux Frost Free 240L"), product("book", "Livro Tudo Sobre Geladeiras", 20)],
      expectedId: "book",
    },
    {
      label: "capa para iPhone 15 -> capa",
      query: "capa para iPhone 15",
      catalog: [product("phone", "Apple iPhone 15 128GB", 5000), product("case", "Capa Silicone Para iPhone 15", 40)],
      expectedId: "case",
    },
    {
      label: "iPhone 15 -> iPhone 15 (NÃO a capa)",
      query: "iPhone 15",
      catalog: [product("phone", "Apple iPhone 15 128GB", 5000), product("case", "Capa Silicone Para iPhone 15", 40)],
      expectedId: "phone",
    },
    {
      label: "caixa para Ryzen 5 -> caixa",
      query: "caixa para Ryzen 5",
      catalog: [product("cpu", "AMD Ryzen 5 5600X Processor", 800), product("box", "AMD Ryzen 5 CPU Box Empty", 15)],
      expectedId: "box",
    },
    {
      label: "RTX 4060 -> RTX 4060",
      query: "RTX 4060",
      catalog: [product("gpu", "Zotac RTX 4060 Twin Edge 8GB Graphics Card", 2000), product("sticker", "RTX 4060 Sticker Decal", 5)],
      expectedId: "gpu",
    },
    {
      label: "suporte para monitor -> suporte",
      query: "suporte para monitor",
      catalog: [product("monitor", "Monitor LG UltraGear 27 144Hz", 1500), product("stand", "Suporte Articulado Para Monitor", 60)],
      expectedId: "stand",
    },
    {
      label: "monitor -> monitor (NÃO o suporte)",
      query: "monitor",
      catalog: [product("monitor", "Monitor LG UltraGear 27 144Hz", 1500), product("stand", "Suporte Articulado Para Monitor", 60)],
      expectedId: "monitor",
    },
    {
      label: "película iPhone 15 -> película",
      query: "película iPhone 15",
      catalog: [product("phone", "Apple iPhone 15 128GB", 5000), product("film", "Pelicula de Vidro Para iPhone 15", 15)],
      expectedId: "film",
    },
    {
      label: "manual de iPhone 15 -> manual",
      query: "manual de iPhone 15",
      catalog: [product("phone", "Apple iPhone 15 128GB", 5000), product("manual", "Manual do Usuario iPhone 15 Guia Completo", 10)],
      expectedId: "manual",
    },
  ];

  for (const c of MATRIX) {
    const result = await top1(c.catalog, c.query);
    check(`[matriz] ${c.label}`, result === c.expectedId);
  }

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main();
