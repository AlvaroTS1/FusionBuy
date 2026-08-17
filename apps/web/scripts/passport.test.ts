/**
 * Testes · Fusion Shopping Passport™ (Missão Omega)
 * Insights 100% determinísticos — cada um só existe se o dado real existir.
 */
import { buildPassportInsights } from "../src/lib/passport-insights";
import { emptySnapshot, type MemorySnapshot } from "../src/engines/memory/types";
import type { Product } from "../src/engines/product-index/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

const NOW = Date.parse("2026-07-17T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();

function snapWith(partial: Partial<MemorySnapshot>): MemorySnapshot {
  return { ...emptySnapshot(), ...partial };
}

function fakeProduct(id: string, title: string): Product {
  return {
    id, title, description: "",
    brand: { id: "b", name: "Marca", slug: "m" },
    category: { id: "c", name: "Cat", slug: "c" },
    imageUrl: "https://x/i.png", attributes: {},
    rating: 4, ratingCount: 10, popularity: 50,
    offers: [{ id: `${id}-o`, store: "Loja", connector: "seed", priceBRL: 100, url: "https://x/p", inStock: true, freeShipping: false, installments: null }],
  };
}

function run() {
  console.log("[1] Usuário novo — nunca inventa briefing");
  check("snapshot vazio -> zero insights", buildPassportInsights(emptySnapshot(), NOW).length === 0);

  console.log("\n[2] Projeto 'montando PC' — checklist real do histórico");
  const pcSnap = snapWith({
    history: [
      { id: "1", query: "SSD Samsung 990 Pro", source: "text", resultCount: 5, at: hoursAgo(2) },
      { id: "2", query: "Ryzen 9800X3D", source: "text", resultCount: 3, at: hoursAgo(20) },
      { id: "3", query: "RTX 5070", source: "text", resultCount: 4, at: hoursAgo(40) },
    ],
  });
  const pc = buildPassportInsights(pcSnap, NOW).find((i) => i.kind === "project_pc");
  check("3 componentes -> projeto detectado", pc !== undefined);
  check("SSD/CPU/GPU marcados como encontrados", pc?.kind === "project_pc" && pc.found.includes("SSD") && pc.found.includes("Processador") && pc.found.includes("Placa de vídeo"));
  check("fonte/gabinete listados como faltando", pc?.kind === "project_pc" && pc.missing.includes("Fonte") && pc.missing.includes("Gabinete"));
  check("sugere buscar o que falta", pc?.kind === "project_pc" && pc.suggestedQuery !== null);

  console.log("\n[3] Projeto NÃO detectado com 1 componente só (sem falso positivo)");
  const oneSnap = snapWith({ history: [{ id: "1", query: "ssd nvme", source: "text", resultCount: 5, at: hoursAgo(1) }] });
  check("1 componente -> sem insight de projeto", buildPassportInsights(oneSnap, NOW).every((i) => i.kind !== "project_pc"));

  console.log("\n[4] Projeto expira — buscas de 8+ dias não contam");
  const oldSnap = snapWith({
    history: [
      { id: "1", query: "ssd nvme", source: "text", resultCount: 5, at: hoursAgo(200) },
      { id: "2", query: "ryzen 7600", source: "text", resultCount: 3, at: hoursAgo(210) },
    ],
  });
  check("histórico velho -> sem projeto", buildPassportInsights(oldSnap, NOW).every((i) => i.kind !== "project_pc"));

  console.log("\n[5] Retomar busca — só quando recente (<48h)");
  const resume = buildPassportInsights(snapWith({ history: [{ id: "1", query: "monitor lg", source: "text", resultCount: 7, at: hoursAgo(3) }] }), NOW).find((i) => i.kind === "resume_search");
  check("busca de 3h atrás -> retomar", resume !== undefined && resume.kind === "resume_search" && resume.query === "monitor lg");
  const stale = buildPassportInsights(snapWith({ history: [{ id: "1", query: "monitor lg", source: "text", resultCount: 7, at: hoursAgo(72) }] }), NOW).find((i) => i.kind === "resume_search");
  check("busca de 3 dias atrás -> não retoma", stale === undefined);

  console.log("\n[6] Favoritos no radar — contagem real");
  const p = fakeProduct("p1", "SSD 1TB");
  const favSnap = snapWith({
    favorites: [{ product: p, addedAt: hoursAgo(5), lastPriceBRL: 100, lastStore: "Loja", lastImage: p.imageUrl, updatedAt: hoursAgo(5) }],
  });
  const watch = buildPassportInsights(favSnap, NOW).find((i) => i.kind === "favorites_watch");
  check("1 favorito -> radar com count 1", watch !== undefined && watch.kind === "favorites_watch" && watch.count === 1);

  console.log("\n[7] Coleção — só com produtos dentro");
  const emptyCol = snapWith({ collections: [{ id: "c1", name: "Setup", icon: "📦", note: "", productIds: [], createdAt: hoursAgo(1), updatedAt: hoursAgo(1) }] });
  check("coleção vazia -> sem insight", buildPassportInsights(emptyCol, NOW).every((i) => i.kind !== "collection"));
  const fullCol = snapWith({ collections: [{ id: "c1", name: "Setup", icon: "📦", note: "", productIds: ["p1", "p2"], createdAt: hoursAgo(1), updatedAt: hoursAgo(1) }] });
  const col = buildPassportInsights(fullCol, NOW).find((i) => i.kind === "collection");
  check("coleção com 2 produtos -> insight", col !== undefined && col.kind === "collection" && col.detail.includes("2"));

  console.log("\n[8] Perfil — só com preferência real aprendida");
  const noPref = buildPassportInsights(snapWith({ history: [{ id: "1", query: "x", source: "text", resultCount: 0, at: hoursAgo(1) }] }), NOW).find((i) => i.kind === "profile");
  check("sem preferências -> sem insight de perfil", noPref === undefined);
  const prefSnap = snapWith({ preferences: { ...emptySnapshot().preferences, brands: { Samsung: 5, LG: 2 }, categories: { Hardware: 4 } } });
  const prof = buildPassportInsights(prefSnap, NOW).find((i) => i.kind === "profile");
  check("com preferências -> perfil cita a marca top", prof !== undefined && prof.detail.includes("Samsung"));

  console.log("\n[9] Ordem de valor — projeto vem antes de perfil");
  const both = buildPassportInsights(snapWith({
    history: pcSnap.history,
    preferences: prefSnap.preferences,
  }), NOW);
  check("projeto é o primeiro insight", both[0]?.kind === "project_pc");

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
