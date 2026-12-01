/**
 * Recuperação — Semana 1 (diagnóstico 01/12/2026). Casos REAIS medidos em
 * produção, reproduzidos com produtos sintéticos: roda sem banco/credencial.
 *   npx tsx scripts/recovery-week1.test.ts
 */
import { demoteImports, isImportOnly, IMPORT_NOTICE } from "../src/lib/import-demotion";
import { dedupeByStoreTitlePrice } from "../src/lib/result-diversity";
import { validateResults } from "../src/engines/search-quality";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function product(id: string, title: string, connector: string, store: string, priceBRL: number, category = "Geral") {
  return {
    id, title, description: title, brand: { id: "b", name: "Generic", slug: "generic" },
    category: { id: "c", name: category, slug: "c" }, imageUrl: "x", attributes: {},
    rating: 0, ratingCount: 0, popularity: 0,
    offers: [{ id: id + "-o", store, connector, priceBRL, url: "https://x.test/" + id, inStock: true, freeShipping: false, installments: null }],
  } as any;
}
const ranked = (p: any, score = 0.9) => ({ product: p, score, reason: "teste" }) as any;

console.log("\n[1] Importado (eBay EUA) nunca fica acima de oferta nacional");
{
  const list = [
    ranked(product("e1", "Sony PlayStation 5 Console", "ebay", "eBay", 2500), 0.99),
    ranked(product("a1", "Console PlayStation 5 Slim", "awin-feed", "Fast Shop", 3799), 0.8),
    ranked(product("e2", "PS5 Console Disc", "ebay", "eBay", 2600), 0.95),
    ranked(product("a2", "PlayStation 5 Digital", "awin-feed", "Casas Bahia", 3499), 0.7),
  ];
  const out = demoteImports(list);
  check("nacionais primeiro, na ordem original", out.map((r: any) => r.product.id).join(",") === "a1,a2,e1,e2");
  check("importado recebe aviso de frete/impostos", out[2].reason.includes(IMPORT_NOTICE));
  check("nacional não recebe aviso", !out[0].reason.includes(IMPORT_NOTICE));
  check("nada é descartado", out.length === list.length);
  check("aviso não duplica em 2ª passada", demoteImports(out)[2].reason.split(IMPORT_NOTICE).length === 2);
}

console.log("\n[2] Só importados disponíveis -> continuam aparecendo (nunca busca vazia por causa disto)");
{
  const out = demoteImports([ranked(product("e1", "RTX 4060 MSI", "ebay", "eBay", 1800))]);
  check("1 resultado mantido", out.length === 1 && isImportOnly(out[0].product));
}

console.log("\n[3] Dedup ignora diferença de centavos/pontuação (air fryer: 63/145 duplicados)");
{
  const list = [
    ranked(product("1", "Air Fryer Mondial 4L Preta", "ebay", "eBay", 143.67)),
    ranked(product("2", "Air Fryer Mondial 4L - Preta", "ebay", "eBay", 151.2)),
    ranked(product("3", "Air Fryer Mondial 4L Preta", "awin-feed", "Casas Bahia", 299)),
  ];
  const out = dedupeByStoreTitlePrice(list);
  check("mantém 1º do eBay + o da Casas Bahia", out.map((r: any) => r.product.id).join(",") === "1,3");
}

console.log("\n[4] Tipo de produto errado é descartado");
{
  const cases: Array<[string, any, boolean]> = [
    ["liquidificador", product("cd", "Liquidificador - Audio CD", "ebay", "eBay", 40), false],
    ["liquidificador", product("ok", "Liquidificador Arno Power Mix 550W", "awin-feed", "Arno", 199), true],
    ["cadeira gamer", product("sv", "Serviço de Montagem de Cadeira Gamer", "awin-feed", "Casas Bahia", 89), false],
    ["cadeira gamer", product("ok2", "Cadeira Gamer Reclinável Fácil Montagem", "awin-feed", "Efacil", 899), true],
    ["tênis de corrida", product("sd", "Sandália Feminina Tênis Comfort", "awin-feed", "Dafiti", 120), false],
    ["tênis de corrida", product("ok3", "Tênis de Corrida Olympikus Corre 3", "awin-feed", "Dafiti", 349), true],
    ["cd do coldplay", product("cd2", "Coldplay Parachutes Audio CD", "ebay", "eBay", 60), true],
  ];
  for (const [q, p, expectKeep] of cases) {
    const { kept } = validateResults({ category: null, brand: null, text: q }, [p]);
    check(`"${q}" ${expectKeep ? "mantém" : "descarta"} "${p.title}"`, (kept.length === 1) === expectKeep);
  }
}

console.log(`\n${passed} ok, ${failed} falhas`);
process.exit(failed > 0 ? 1 : 0);
