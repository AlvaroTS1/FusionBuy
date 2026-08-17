import { evaluateProductIntent } from "../src/engines/search-quality/product-intent-filter";
import type { BroadCategory } from "../src/engines/product-knowledge";

const BASE_URL = process.env.FUSIONBUY_BASE_URL ?? "https://fusionbuy.atssistemas.ia.br";

type QueryCase = {
  text: string;
  category: BroadCategory | null;
  brand: string | null;
  forbidden: string[];
};

const CASES: QueryCase[] = [
  { text: "notebook", category: "notebook", brand: null, forbidden: ["case", "cover", "journal", "notebook set", "caderno", "carnet", "sleeve"] },
  { text: "notebook dell", category: "notebook", brand: "dell", forbidden: ["case", "cover", "journal", "caderno", "carnet", "sleeve"] },
  { text: "dell latitude 7400", category: "notebook", brand: "dell", forbidden: ["case", "cover", "sleeve", "bag"] },
  { text: "ssd kingston", category: "hardware", brand: "kingston", forbidden: ["adapter", "cable", "case", "enclosure", "heatsink"] },
  { text: "samsung 990 pro", category: "hardware", brand: "samsung", forbidden: ["adapter", "cable", "case", "heatsink"] },
  { text: "iphone 16 pro", category: "celular", brand: "apple", forbidden: ["case", "cover", "charger", "film", "pelicula", "protector"] },
  { text: "playstation 5", category: "games", brand: "sony", forbidden: ["charger", "controller", "cover", "skin", "stand"] },
  { text: "monitor lg", category: "monitor", brand: "lg", forbidden: ["arm", "bracket", "cable", "stand", "suporte"] },
  { text: "nike air max 90", category: "calcados", brand: "nike", forbidden: ["cleaner", "lace", "sock", "palmilha"] },
  { text: "drone dji", category: "drone", brand: "dji", forbidden: ["bag", "battery", "case", "propeller"] },
];

async function postJson(path: string, body: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`${path} -> HTTP ${res.status}`);
  }
  return res.json();
}

async function run() {
  let passed = 0;
  let failed = 0;

  for (const test of CASES) {
    const response = await postJson("/api/search", { text: test.text, sort: "relevance" });
    const top = Array.isArray(response.results) ? response.results.slice(0, 10) : [];
    const top1 = top[0] ?? null;
    const top1Text = `${top1?.title ?? ""} ${top1?.category?.name ?? ""}`.toLowerCase();
    const forbiddenHit = test.forbidden.find((term) => top1Text.includes(term));
    const intentDecision = top1
      ? evaluateProductIntent({ category: test.category, brand: test.brand, text: test.text }, top1 as any)
      : null;
    const top1Score = intentDecision?.score ?? 0;

    if (top1 && !forbiddenHit && intentDecision?.keep) {
      passed++;
      console.log(`PASS · ${test.text} -> ${top1.title} | score ${top1Score} | top10 ${top.length}`);
    } else {
      failed++;
      console.log(
        `FAIL · ${test.text} -> ${top1?.title ?? "sem resultado"} | termo proibido: ${forbiddenHit ?? "nenhum"} | keep: ${intentDecision?.keep ?? false} | motivo: ${intentDecision?.detail ?? "sem resultado"} | score ${top1Score}`,
      );
    }
  }

  console.log(`\nRESULTADO PRODUÇÃO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(String(err));
  process.exit(1);
});
