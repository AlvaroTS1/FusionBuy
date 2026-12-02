/*
 * Regressão de qualidade de busca (02/12/2026).
 *
 * [1] Regras do motor de relevância em casos sintéticos (variante, modelo,
 *     acessório, público, comissão nunca atravessa relevância, GTIN, orçamento).
 * [2] As 34 buscas reais (16 da auditoria + iPhone, notebook, GPU, smartwatch,
 *     air fryer, cadeira gamer, variantes, sinônimos) capturadas da produção em
 *     02/12 e reordenadas pelo pipeline novo — limites mínimos de qualidade.
 */
import { join } from "path";
import { readFileSync } from "fs";
import type { Offer, Product } from "../src/engines/product-index/types";
import { assessRelevance, buildQueryProfile, dropBudgetKeywords, stripBudget } from "../src/lib/relevance-ranking";
import { validateResults } from "../src/engines/search-quality";
import { orderAndFilterSearchResults, shouldShowShortcutsFirst } from "../src/lib/search-ordering";
import { mergeByGtin } from "../src/lib/result-diversity";
import { offerPriceNotice } from "../src/lib/price-notice";
import { canonicalTokens } from "../src/engines/query/tokenizer";
import { retrievalEquivalents } from "../src/engines/query/lexicon";
import pt from "../src/i18n/dictionaries/pt";
import { evaluate, summarize } from "./search-quality/eval";

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };

let seq = 0;
function prod(title: string, o: Partial<Offer> = {}, attrs: Record<string, string> = {}): Product {
  seq++;
  return {
    id: `p${seq}`, title, description: "", brand: { id: "", name: "", slug: "" }, category: { id: "", name: "", slug: "" },
    imageUrl: "", attributes: attrs, rating: 4, ratingCount: 10, popularity: 10,
    offers: [{ id: `o${seq}`, store: o.store ?? "Loja BR", connector: o.connector ?? "awin-feed", priceBRL: o.priceBRL ?? 100, url: "https://x", inStock: true, freeShipping: false, installments: null, ...o } as Offer],
  };
}
const band = (q: string, t: string) => assessRelevance(prod(t), buildQueryProfile(q)).band;

console.log("\n[1] Motor de relevância");
check("iPhone 15 × capa para iPhone 15 → errado", band("iPhone 15", "Capa para iPhone 15 Silicone") === 0);
check("capa para iPhone 15 × capa → certo", band("capa para iPhone 15", "Capa Silicone iPhone 15 Preta") >= 3);
check("capa para iPhone 15 × o próprio iPhone → errado", band("capa para iPhone 15", "Apple iPhone 15 128GB Preto") === 0);
check("iPhone 15 × iPhone 15 Pro Max → nunca 'exato'", band("iPhone 15", "Apple iPhone 15 Pro Max 256GB") < 4);
check("iPhone 15 × iPhone 13 → errado", band("iPhone 15", "Apple iPhone 13 128GB") === 0);
check("RTX 4060 × RTX 4070 → errado", band("RTX 4060", "Placa de Vídeo RTX 4070 12GB") === 0);
check("Revolution 7 × Revolution 8 → errado", band("tênis Nike Revolution 7 masculino", "Tênis Nike Revolution 8 Masculino") === 0);
check("masculino × infantil → errado", band("tênis Nike Revolution 7 masculino", "Tênis Nike Revolution 7 Infantil") === 0);
check("Revolution 7 × Precision 7 → no máximo fraco", band("tênis Nike Revolution 7 masculino", "Tênis Nike Precision 7 Masculino") <= 1);
check("air fryer 220V × 127V → errado", band("air fryer 4 litros 220V", "Air Fryer Britânia 4 Litros 127V") === 0);
check("air fryer 220V × bivolt → aceito", band("air fryer 4 litros 220V", "Air Fryer Britânia 4 Litros Bivolt") > 0);
check("iPhone 13 256GB × 128GB → errado", band("iPhone 13 256GB azul", "Apple iPhone 13 128GB Azul") === 0);
check("iPhone 13 256GB azul × azul 256GB → exato", band("iPhone 13 256GB azul", "Apple iPhone 13 256GB Azul") === 4);
check("TV 50 polegadas × 50\" → exato", band("smart TV 50 polegadas", 'Smart TV LED 50" 4K Philco') === 4);
check("TV 50 × TV 55 → errado", band("smart TV 50 polegadas", 'Smart TV LED 55" 4K Philco') === 0);
check("air fryer × papel para air fryer → errado", band("air fryer", "Papel para Air Fryer 50 unidades") === 0);
check("perfume masculino × feminino → errado", band("perfume masculino", "Perfume Feminino Floral 100ml") === 0);
check("usado sem pedir 'novo' → fica, mas abaixo de 'exato'", band("Galaxy S24 256GB", "Samsung Galaxy S24 256GB Usado") === 2);

console.log("\n[2] Comissão nunca atravessa relevância");
{
  const wrongPaid = prod("Capa para iPhone 15", { connector: "awin-feed", priceBRL: 30 });
  const rightUnpaid = prod("Apple iPhone 15 128GB Preto", { connector: "seed", priceBRL: 5000 });
  const { results, wrong } = orderAndFilterSearchResults([wrongPaid, rightUnpaid], { text: "iPhone 15", requiredTerms: ["iPhone 15"] });
  check("produto certo sem comissão fica em 1º", results[0]?.product.id === rightUnpaid.id);
  check("produto errado com comissão sai da lista", wrong.some((w) => w.product.id === wrongPaid.id));
  const brPaid = prod("Apple iPhone 15 128GB Preto", { connector: "awin-feed", priceBRL: 5200 });
  const r2 = orderAndFilterSearchResults([rightUnpaid, brPaid], { text: "iPhone 15", requiredTerms: ["iPhone 15"] }).results;
  check("mesma relevância → brasileiro com comissão primeiro", r2[0]?.product.id === brPaid.id);
  check("nada certo → atalhos primeiro", shouldShowShortcutsFirst([]));
  check("produto exato no topo → lista primeiro", !shouldShowShortcutsFirst(r2));
}

console.log("\n[3] Duplicados e variantes (GTIN)");
{
  const g = "7899963919435";
  const a = prod("Air Fryer X 4L Preta", { store: "Loja A" }, { gtin: g });
  const b = prod("Air Fryer X 4L Preta - oferta", { store: "Loja A" }, { gtin: g });
  const c = prod("Fritadeira Air Fryer X Preta", { store: "Loja B" }, { gtin: g });
  const d = prod("Air Fryer X 4L Branca", { store: "Loja B" }, { gtin: "7891234567895" });
  const e = prod("Air Fryer X 4L Preta", { store: "Loja C" });
  const out = mergeByGtin([a, b, c, d, e].map((p, i) => ({ product: p, score: 1 - i / 10, reason: "" })));
  check("mesmo GTIN + mesma loja → uma posição", out.filter((r) => r.product.attributes.gtin === g).length === 1);
  check("mesmo GTIN em outra loja → vira oferta do mesmo produto", out[0].product.offers.length === 2);
  check("GTIN diferente (outra cor) nunca é agrupado", out.some((r) => r.product.id === d.id));
  check("sem GTIN nada é agrupado entre lojas", out.some((r) => r.product.id === e.id));
  check("entrada não é mutada", a.offers.length === 1);
}

console.log("\n[4] Preço, orçamento e sinônimos");
check("preço convertido do eBay ganha aviso", offerPriceNotice(pt, prod("x", { connector: "ebay" }).offers[0]) === pt.price.convertedForeign);
check("oferta Awin sem aviso de conversão", offerPriceNotice(pt, prod("x").offers[0]) !== pt.price.convertedForeign);
check("orçamento 'até R$ 3.000' não vira palavra-chave", JSON.stringify(dropBudgetKeywords(["notebook", "trabalho", "000"], "notebook para trabalho até R$ 3.000")) === '["notebook","trabalho"]');
check("orçamento 'até R$ 500' não vira palavra-chave", !dropBudgetKeywords(["tênis", "corrida", "500"], "tênis de corrida até R$ 500").includes("500"));
check("número do produto fica (iPhone 15)", dropBudgetKeywords(["iPhone", "15"], "iPhone 15").includes("15"));
{
  // Bug de produção (02/12, pós-deploy): o filtro de qualidade recebia o texto
  // com "até R$ 500" e exigia "500" no título — "tênis de corrida até R$ 500"
  // ficava vazio. O discovery passa stripBudget(texto) para o filtro.
  const shoes = [prod("Tênis De Corrida Mizuno Virtue 2 Feminino"), prod("Tênis Adidas Duramo SL2 Running Branco")];
  const text = "tênis de corrida até R$ 500";
  check("orçamento não vira token exigido no filtro de qualidade", validateResults({ category: null, brand: null, text: stripBudget(text) }, shoes).kept.length === 2);
  check("stripBudget remove 'até R$ 500'", !stripBudget(text).includes("500"));
}
check("fritadeira sem óleo ≡ air fryer (tokens)", canonicalTokens("Fritadeira Elétrica Sem Óleo Mondial").includes("fryer"));
check("relógio inteligente ≡ smartwatch (tokens)", canonicalTokens("relógio inteligente").includes("smartwatch"));
check("recuperação: air fryer também busca 'fritadeira sem óleo'", retrievalEquivalents("air fryer").includes("fritadeira sem óleo"));
check("recuperação: termo comum não muda", JSON.stringify(retrievalEquivalents("furadeira")) === '["furadeira"]');

console.log("\n[5] Bateria real (34 buscas, produção 02/12) — antes × depois");
{
  const fx = JSON.parse(readFileSync(join(__dirname, "search-quality/fixtures/baseline-20261202.json"), "utf8"));
  const before = summarize(evaluate(fx, false));
  const after = summarize(evaluate(fx, true));
  console.log(`  antes:  ${JSON.stringify(before)}`);
  console.log(`  depois: ${JSON.stringify(after)}`);
  check("1º resultado nunca é de fonte sem comissão e com preço convertido", after.pctBRTop10 === 1);
  check("% brasileiros no top 10 = 100%", after.pctBRTop10 === 1);
  check("% com comissão no top 10 = 100%", after.pctMonetizedTop10 === 1);
  check("duplicados no top 10 = 0", after.dupTop10 === 0);
  check("1º certo E brasileiro não piora", after.top1CorrectBR >= before.top1CorrectBR);
  check("toda busca com resultado tem o 1º resultado certo, exceto sem oferta BR exata (≤ 2)", after.cases - after.empty - after.top1Correct <= 2);
  check("reordenação local < 200 ms por busca", after.rerankMsMax < 200);
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
if (failed > 0) process.exit(1);
