/**
 * Object Matching — matriz adversarial (Fase 5)
 * Granularidade mais fina que role: dois candidatos podem ter o MESMO
 * papel ("accessory") mas serem objetos diferentes ("película" != "capa").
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
  const CASES: Array<{ label: string; query: string; catalog: Product[]; expectedId: string }> = [
    // ---- primary vs accessory ----
    {
      label: "iPhone 15 -> iPhone 15 (não capa, não película)",
      query: "iPhone 15",
      catalog: [product("phone", "Apple iPhone 15 128GB", 5000), product("case", "Capa Silicone Para iPhone 15", 40), product("film", "Pelicula de Vidro Para iPhone 15", 15)],
      expectedId: "phone",
    },
    {
      label: "capa iPhone 15 -> capa (não película, não telefone)",
      query: "capa iPhone 15",
      catalog: [product("phone", "Apple iPhone 15 128GB", 5000), product("case", "Capa Silicone Para iPhone 15", 40), product("film", "Pelicula de Vidro Para iPhone 15", 15)],
      expectedId: "case",
    },
    {
      label: "película iPhone 15 -> película (não capa, não telefone)",
      query: "película iPhone 15",
      catalog: [product("phone", "Apple iPhone 15 128GB", 5000), product("case", "Capa Silicone Para iPhone 15", 40), product("film", "Pelicula de Vidro Para iPhone 15", 15)],
      expectedId: "film",
    },
    // ---- accessory subtype (o caso principal desta fase) ----
    {
      label: "película iPhone -> película, NUNCA capa",
      query: "película iPhone",
      catalog: [product("case", "Capa Silicone iPhone", 30), product("film", "Pelicula iPhone Vidro Temperado", 15)],
      expectedId: "film",
    },
    {
      label: "capa iPhone -> capa, NUNCA película",
      query: "capa iPhone",
      catalog: [product("case", "Capa Silicone iPhone", 30), product("film", "Pelicula iPhone Vidro Temperado", 15)],
      expectedId: "case",
    },
    {
      label: "carregador notebook -> carregador, NUNCA cabo",
      query: "carregador notebook",
      catalog: [product("charger", "Carregador Notebook Dell 65W", 80), product("cable", "Cabo USB Notebook Dell", 20)],
      expectedId: "charger",
    },
    {
      label: "cabo USB -> cabo, NUNCA carregador",
      query: "cabo USB",
      catalog: [product("charger", "Carregador USB Turbo 25W", 40), product("cable", "Cabo USB Tipo C 1m", 15)],
      expectedId: "cable",
    },
    {
      label: "suporte monitor -> suporte, NUNCA o monitor",
      query: "suporte monitor",
      catalog: [product("monitor", "Monitor LG 24 Full HD", 900), product("stand", "Suporte Articulado Monitor", 60)],
      expectedId: "stand",
    },
    // ---- primary vs replacement ----
    {
      label: "microondas -> microondas, NUNCA pé para microondas",
      query: "microondas",
      catalog: [product("correct", "Microondas Electrolux 20L Branco", 600), product("part", "Pé Para Microondas W11536844", 15)],
      expectedId: "correct",
    },
    // ---- media ----
    {
      label: "livro sobre geladeira -> livro, NUNCA a geladeira",
      query: "livro sobre geladeira",
      catalog: [product("fridge", "Geladeira Electrolux Frost Free 240L", 2200), product("book", "Livro Tudo Sobre Geladeiras", 20)],
      expectedId: "book",
    },
    // ---- accent invariance (mesmo veredito, com e sem acento) ----
    {
      label: "pelicula iPhone (sem acento) -> película, mesmo resultado",
      query: "pelicula iPhone",
      catalog: [product("case", "Capa Silicone iPhone", 30), product("film", "Pelicula iPhone Vidro Temperado", 15)],
      expectedId: "film",
    },
  ];

  for (const c of CASES) {
    const result = await top1(c.catalog, c.query);
    check(`[object] ${c.label}`, result === c.expectedId);
  }

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main();
