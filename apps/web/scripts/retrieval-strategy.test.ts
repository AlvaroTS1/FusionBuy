/**
 * Retrieval Strategy · PrismaFeedStore (Reconstrução do Motor de Busca)
 * Prova o P0 real de produção: "air fryer" — SQL de token único (OR solto,
 * take=300, sem ORDER BY) deixava "Tênis Nike Air Max" (bate em "air")
 * competir por vaga com air fryers reais, e às vezes vencer o corte.
 * Agora: combinação de tokens (AND) é a estratégia primária, fallback OR só
 * complementa, e o resultado final é sempre ordenado por relevância (quantos
 * termos de refino o produto realmente contém) ANTES do Search
 * Quality/Ranking rodarem.
 */
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://u:p@localhost:5432/db";
import { PrismaFeedStore } from "../src/engines/feed/store";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function row(id: string, title: string, brand: string, category: string) {
  return { id, merchantKey: "m", merchantName: "M", externalId: id, gtin: null, title, description: "", brand, category, priceBRL: 199, imageUrl: "x", deeplink: "d", inStock: true };
}

async function run() {
  console.log("\n[1] 'air fryer' — combinação de tokens prioriza o produto real sobre ruído de token único");
  {
    const store: any = new PrismaFeedStore();
    const calls: any[] = [];
    store.prisma = {
      feedProduct: {
        findMany: async ({ where, take }: any) => {
          calls.push({ where, take });
          if (calls.length === 1) return [row("1", "Air Fryer Mondial 4L Digital", "Mondial", "Eletro")];
          return [row("1", "Air Fryer Mondial 4L Digital", "Mondial", "Eletro"), row("2", "Tenis Nike Air Max 90", "Nike", "Calcados")];
        },
      },
    };
    const results = await store.search({ keywords: ["air", "fryer"] });
    check("1ª chamada SQL usa AND (combinação de tokens)", JSON.stringify(calls[0].where).includes('"AND"'));
    check("fallback OR dispara quando o AND devolve pouco", calls.length === 2);
    check("air fryer real vem em 1º (2 termos batem, contra 1 do Nike)", results[0]?.title === "Air Fryer Mondial 4L Digital");
    check("Nike Air Max continua no pool (Quality decide depois), mas atrás", results[1]?.title === "Tenis Nike Air Max 90");
  }

  console.log("\n[2] AND não roda para 1 keyword só (nada pra combinar) — comportamento de sempre preservado");
  {
    const store: any = new PrismaFeedStore();
    const calls: any[] = [];
    store.prisma = { feedProduct: { findMany: async ({ where, take }: any) => { calls.push({ where, take }); return [row("1", "Tenis Nike Air Max", "Nike", "Calcados")]; } } };
    await store.search({ keywords: ["tenis"] });
    check("1 keyword só -> 1 chamada (sem AND desnecessário)", calls.length === 1);
  }

  console.log("\n[3] Marca escrita + 1 keyword: AND roda (marca escrita sempre ancora)");
  {
    const store: any = new PrismaFeedStore();
    const calls: any[] = [];
    store.prisma = { feedProduct: { findMany: async ({ where, take }: any) => { calls.push({ where, take }); return Array.from({ length: 50 }, (_, i) => row(String(i), "Tenis Nike Air Max " + i, "Nike", "Calcados")); } } };
    // "tênis nike": o Intent Engine devolve a marca também nas palavras-chave.
    // Marca só inferida (fora das palavras) não ancora — ver search-coverage.test.ts.
    await store.search({ keywords: ["tenis", "Nike"], brand: "Nike" });
    check("marca ancora o AND mesmo com 1 keyword de refino", JSON.stringify(calls[0].where).includes('"AND"') && JSON.stringify(calls[0].where).includes("Nike"));
    check("pool suficiente -> sem chamada de fallback", calls.length === 1);
  }

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
