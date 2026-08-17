/* Testes do Fusion Memory Engine + Analytics + Vision Layer (Sprint 11). */
import { InMemoryStore } from "../src/engines/memory/in-memory-store";
import { MemoryEngine } from "../src/engines/memory/memory-engine";
import { InMemoryAnalytics, nullAnalytics } from "../src/engines/analytics/recorder";
import { nullVision } from "../src/engines/vision/null-vision";
import type { RepoDeps } from "../src/engines/memory/repositories";
import type { Product } from "../src/engines/product-index/types";

let passed = 0, failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function prod(id: string, opts: { brand?: string; cat?: string; store?: string; price?: number; free?: boolean; cor?: string } = {}): Product {
  return {
    id,
    title: `Produto ${id}`,
    description: "",
    brand: { id: "b", name: opts.brand ?? "Nike", slug: "b" },
    category: { id: "c", name: opts.cat ?? "Calçados", slug: "c" },
    imageUrl: `https://x/${id}.png`,
    attributes: opts.cor ? { cor: opts.cor } : {},
    rating: 4,
    ratingCount: 10,
    popularity: 10,
    offers: [{ id: `${id}-o`, store: opts.store ?? "Netshoes", connector: "seed", priceBRL: opts.price ?? 100, url: "https://x", inStock: true, freeShipping: opts.free ?? false, installments: null }],
  };
}

function engine() {
  let n = 0;
  const deps: RepoDeps = { now: () => new Date(1_700_000_000_000 + n * 1000).toISOString(), id: () => `id-${++n}` };
  return new MemoryEngine(new InMemoryStore(), deps);
}

function run() {
  console.log("\n[1] Histórico");
  let m = engine();
  m.recordSearch("tenis", "text", 5);
  m.recordSearch("notebook", "text", 3);
  check("lista mais recente primeiro", m.history.list()[0].query === "notebook");
  check("registra fonte e contagem", m.history.list()[0].source === "text" && m.history.list()[0].resultCount === 3);
  const hid = m.history.list()[0].id;
  m.history.remove(hid);
  check("remove por id", m.history.list().length === 1);
  m.history.clear();
  check("limpa histórico", m.history.list().length === 0);

  console.log("\n[2] Favoritos (com snapshot de preço/loja)");
  m = engine();
  m.favorite(prod("p1", { store: "Amazon", price: 250 }));
  check("has = true", m.favorites.has("p1"));
  check("snapshot preço/loja", m.favorites.list()[0].lastPriceBRL === 250 && m.favorites.list()[0].lastStore === "Amazon");
  m.unfavorite("p1");
  check("remove favorito", m.favorites.has("p1") === false);

  console.log("\n[3] Coleções");
  m = engine();
  const col = m.collections.create("Viagem", "✈️");
  m.collections.addProduct(col.id, "p1");
  m.collections.addProduct(col.id, "p1"); // dedup
  check("cria coleção", m.collections.list()[0].name === "Viagem");
  check("adiciona produto (dedup)", m.collections.list()[0].productIds.length === 1);
  m.collections.removeProduct(col.id, "p1");
  check("remove produto da coleção", m.collections.list()[0].productIds.length === 0);
  m.collections.remove(col.id);
  check("remove coleção", m.collections.list().length === 0);

  console.log("\n[4] Preferências aprendidas");
  m = engine();
  m.favorite(prod("a", { brand: "Nike", cat: "Corrida", store: "Netshoes", price: 400, free: true, cor: "Preto" }));
  m.favorite(prod("b", { brand: "Nike", cat: "Corrida", store: "Amazon", price: 600, free: true }));
  m.view(prod("c", { brand: "Adidas", cat: "Casual", store: "Netshoes", price: 200 }));
  const top = m.topPreferences();
  check("marca favorita = Nike", top.brands[0] === "Nike");
  check("categoria top = Corrida", top.categories[0] === "Corrida");
  check("faixa de preço capturada", top.priceRange.min === 200 && top.priceRange.max === 600);
  check("preço médio calculado", top.avgPrice !== null && top.avgPrice! > 0);
  check("afinidade frete grátis", top.prefersFreeShipping === true);

  console.log("\n[5] MemoryEngine · stats + comparação + view");
  m = engine();
  m.recordSearch("q", "camera", 2);
  m.favorite(prod("x"));
  m.view(prod("y"));
  m.compare(["x", "y"]);
  const st = m.stats();
  check("stats reflete tudo", st.searches === 1 && st.favorites === 1 && st.viewed >= 1 && st.comparisons === 1);

  console.log("\n[6] Analytics");
  const a = new InMemoryAnalytics(() => "t");
  a.record({ type: "SearchPerformed", query: "tenis", source: "text", results: 5 });
  a.record({ type: "FavoriteAdded", productId: "p1" });
  a.record({ type: "SearchPerformed", query: "tv", source: "camera", results: 1 });
  check("registra e conta eventos", a.counts().SearchPerformed === 2 && a.counts().FavoriteAdded === 1);
  check("recent retorna mais novo primeiro", a.recent(1)[0].event.type === "SearchPerformed");
  check("nullAnalytics não quebra", (nullAnalytics.record({ type: "HistoryOpened" }), nullAnalytics.recent().length === 0));

  console.log("\n[7] Vision Layer (contratos)");
  nullVision
    .analyze({ dataUrl: "data:,", width: 100, height: 100, capturedAt: new Date(1_700_000_000_000).toISOString(), facing: "environment" })
    .then((r) => {
      check("VisionResult vazio e determinístico", r.objects.length === 0 && Array.isArray(r.keywords));
      check("vision não disponível por padrão", nullVision.available === false);

      console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
      if (failed > 0) process.exit(1);
    });
}

run();
