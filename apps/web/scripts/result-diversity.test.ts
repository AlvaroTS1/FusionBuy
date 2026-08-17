import { dedupeByStoreTitlePrice, diversifyByMerchant } from "../src/lib/result-diversity";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function ranked(id: string, title: string, store: string, priceBRL: number, score = 0.9) {
  return {
    product: {
      id, title, description: title, brand: { id: "b", name: "Generic", slug: "generic" },
      category: { id: "c", name: "Geral", slug: "geral" }, imageUrl: "x", attributes: {},
      rating: 4.5, ratingCount: 10, popularity: 50,
      offers: [{ id: id + "-o", store, connector: "awin-feed", priceBRL, url: "https://x.test", inStock: true, freeShipping: false, installments: null }],
    },
    score, reason: "teste",
  } as any;
}

console.log("\n[1] dedupeByStoreTitlePrice — remove duplicata exata (mesma loja+título+preço)");
{
  const list = [
    ranked("1", "Lavadora de Alta Pressão Wap Eco Fit 2200", "Casas Bahia BR", 199.9, 0.9),
    ranked("2", "Lavadora de Alta Pressão Wap Eco Fit 2200", "Casas Bahia BR", 199.9, 0.85),
    ranked("3", "Lavadora de Alta Pressão Wap Eco Fit 2200 Preta", "Casas Bahia BR", 249.9, 0.8),
  ];
  const out = dedupeByStoreTitlePrice(list);
  check("remove a duplicata exata (id 2)", out.length === 2 && out.map((r: any) => r.product.id).join(",") === "1,3");
}

console.log("\n[2] diversifyByMerchant — não deixa 1 merchant monopolizar o topo, sem descartar nada");
{
  const list = [
    ...Array.from({ length: 10 }, (_, i) => ranked("cb" + i, "Produto Casas Bahia " + i, "Casas Bahia BR", 100 + i, 0.9 - i * 0.01)),
    ranked("nike1", "Produto Nike", "Nike BR", 150, 0.5),
  ];
  const out = diversifyByMerchant(list, 6);
  check("nada foi perdido (mesmo total)", out.length === list.length);
  check("Nike (só 1 do merchant) aparece antes do 7º Casas Bahia (excedente adiado)", out.findIndex((r: any) => r.product.id === "nike1") < out.findIndex((r: any) => r.product.id === "cb6"));
  check("os 6 primeiros Casas Bahia continuam na cabeça, na ordem de score", out.slice(0, 6).every((r: any, i: number) => r.product.id === "cb" + i));
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
if (failed > 0) process.exit(1);
