/**
 * Testes · Memory Engine · mergeSnapshots (Release Candidate 1.0, Objetivo 4)
 * "Nenhuma informação deve ser perdida" ao sincronizar dispositivo <-> conta.
 */
import { mergeSnapshots } from "../src/engines/memory/merge";
import { emptySnapshot } from "../src/engines/memory/types";
import type { FavoriteItem } from "../src/engines/memory/types";
import type { MemorySnapshot as Snap } from "../src/engines/memory/types";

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

function product(id: string): any {
  return {
    id,
    title: `Produto ${id}`,
    description: "",
    brand: { id: "b", name: "Marca", slug: "marca" },
    category: { id: "c", name: "Categoria", slug: "categoria" },
    imageUrl: "https://x/i.png",
    attributes: {},
    rating: 4,
    ratingCount: 10,
    popularity: 50,
    offers: [],
  };
}

function snap(over: Partial<Snap> = {}): Snap {
  return { ...emptySnapshot(), ...over };
}

function run() {
  console.log("[1] Histórico — une sem duplicar, mantém os dois lados");
  const deviceA: Snap = snap({
    history: [{ id: "h1", query: "tenis", source: "text", resultCount: 5, at: "2026-01-01T10:00:00.000Z" }],
  });
  const account: Snap = snap({
    history: [{ id: "h2", query: "notebook", source: "text", resultCount: 3, at: "2026-01-02T10:00:00.000Z" }],
  });
  const merged1 = mergeSnapshots(deviceA, account);
  check("junta os 2 itens de história de dispositivos diferentes", merged1.history.length === 2);
  check("ordena por mais recente primeiro", merged1.history[0].id === "h2");

  console.log("\n[2] Histórico — mesmo id nos dois lados não duplica");
  const dup: Snap = snap({ history: [{ id: "h1", query: "tenis", source: "text", resultCount: 5, at: "2026-01-01T10:00:00.000Z" }] });
  const merged2 = mergeSnapshots(dup, dup);
  check("mesmo item nos 2 lados vira 1 só", merged2.history.length === 1);

  console.log("\n[3] Favoritos — nenhum lado perde o favorito do outro");
  const favA: Snap = snap({ favorites: [{ product: product("P1"), addedAt: "t", lastPriceBRL: 100, lastStore: "Loja A", lastImage: "i", updatedAt: "2026-01-01T00:00:00.000Z" } as FavoriteItem] });
  const favB: Snap = snap({ favorites: [{ product: product("P2"), addedAt: "t", lastPriceBRL: 200, lastStore: "Loja B", lastImage: "i", updatedAt: "2026-01-02T00:00:00.000Z" } as FavoriteItem] });
  const merged3 = mergeSnapshots(favA, favB);
  check("favoritos de dispositivos diferentes são somados (2)", merged3.favorites.length === 2);

  console.log("\n[4] Favoritos — mesmo produto favoritado nos 2 lados: fica o mais atualizado");
  const favOld: Snap = snap({ favorites: [{ product: product("P1"), addedAt: "t", lastPriceBRL: 100, lastStore: "Loja A", lastImage: "i", updatedAt: "2026-01-01T00:00:00.000Z" } as FavoriteItem] });
  const favNew: Snap = snap({ favorites: [{ product: product("P1"), addedAt: "t", lastPriceBRL: 90, lastStore: "Loja B", lastImage: "i", updatedAt: "2026-01-05T00:00:00.000Z" } as FavoriteItem] });
  const merged4 = mergeSnapshots(favOld, favNew);
  check("mantém 1 item (mesmo produto)", merged4.favorites.length === 1);
  check("fica com o preço mais recente (R$90, não R$100)", merged4.favorites[0].lastPriceBRL === 90);

  console.log("\n[5] Coleções — mesma lista em 2 dispositivos une os produtos, nunca perde item");
  const colA: Snap = snap({ collections: [{ id: "c1", name: "Viagem", icon: "📦", note: "", productIds: ["p1", "p2"], createdAt: "t", updatedAt: "2026-01-01T00:00:00.000Z" }] });
  const colB: Snap = snap({ collections: [{ id: "c1", name: "Viagem", icon: "📦", note: "", productIds: ["p2", "p3"], createdAt: "t", updatedAt: "2026-01-02T00:00:00.000Z" }] });
  const merged5 = mergeSnapshots(colA, colB);
  check("continua 1 lista só (mesmo id)", merged5.collections.length === 1);
  check("união dos produtos das 2 versões (p1,p2,p3 = 3), nenhum perdido", merged5.collections[0].productIds.length === 3);

  console.log("\n[6] Preferências — contadores somam (nunca substituem), min/max reais");
  const prefA: Snap = snap({
    preferences: { brands: { Nike: 3 }, categories: {}, stores: {}, colors: {}, priceBand: { min: 100, max: 300, samples: 2, sum: 400 }, freeShippingAffinity: 1, updatedAt: "2026-01-01T00:00:00.000Z" },
  });
  const prefB: Snap = snap({
    preferences: { brands: { Nike: 2, Adidas: 1 }, categories: {}, stores: {}, colors: {}, priceBand: { min: 50, max: 500, samples: 3, sum: 900 }, freeShippingAffinity: 2, updatedAt: "2026-01-02T00:00:00.000Z" },
  });
  const merged6 = mergeSnapshots(prefA, prefB);
  check("contadores de marca somam (Nike 3+2=5)", merged6.preferences.brands.Nike === 5);
  check("marca nova do outro lado aparece (Adidas)", merged6.preferences.brands.Adidas === 1);
  check("faixa de preço usa o mínimo real entre os dois (50)", merged6.preferences.priceBand.min === 50);
  check("faixa de preço usa o máximo real entre os dois (500)", merged6.preferences.priceBand.max === 500);
  check("amostras somam (2+3=5)", merged6.preferences.priceBand.samples === 5);
  check("frete grátis soma (1+2=3)", merged6.preferences.freeShippingAffinity === 3);

  console.log("\n[7] Vistos e comparações — união sem perder nada");
  const viewedA: Snap = snap({ viewed: ["p1", "p2"] });
  const viewedB: Snap = snap({ viewed: ["p3", "p1"] });
  const merged7 = mergeSnapshots(viewedA, viewedB);
  check("vistos unidos sem duplicar (p1,p2,p3 = 3)", merged7.viewed.length === 3);

  const cmpA: Snap = snap({ comparisons: [["p1", "p2"]] });
  const cmpB: Snap = snap({ comparisons: [["p3", "p4"]] });
  const merged8 = mergeSnapshots(cmpA, cmpB);
  check("comparações dos 2 lados somadas (2 grupos)", merged8.comparisons.length === 2);

  console.log("\n[8] Snapshot vazio nos dois lados nunca quebra");
  const mergedEmpty = mergeSnapshots(emptySnapshot(), emptySnapshot());
  check("merge de vazio com vazio não lança e devolve vazio", mergedEmpty.history.length === 0 && mergedEmpty.favorites.length === 0);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
