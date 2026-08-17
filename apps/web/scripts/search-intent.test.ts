/**
 * Search Intent — testes por camada (Reconstrução do núcleo de busca)
 * Testa cada camada do novo contrato isoladamente, não só o resultado
 * final de ponta a ponta:
 *   [1] query -> SearchIntent
 *   [2] product -> ProductProfile
 *   [3] SearchIntent x ProductProfile -> compatibility
 */
import { parseSearchIntent } from "../src/engines/search-intent/parse-intent";
import { buildProductProfile } from "../src/engines/search-intent/product-profile";
import { evaluateCompatibility } from "../src/engines/search-intent/compatibility";
import type { Product } from "../src/engines/product-index/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function product(title: string, category = "Geral"): Product {
  return {
    id: "x", title, description: title,
    brand: { id: "b", name: "Generic", slug: "generic" },
    category: { id: "c", name: category, slug: category.toLowerCase() },
    imageUrl: "x", attributes: {}, rating: 4.5, ratingCount: 10, popularity: 50,
    offers: [{ id: "o", store: "eBay", connector: "ebay", priceBRL: 500, url: "https://ebay.test/x", inStock: true, freeShipping: false, installments: null }],
  } as any;
}

console.log("\n[1] query -> SearchIntent");
{
  const a = parseSearchIntent("capa para iphone 15");
  check("'capa para iphone 15': object=capa", a.object === "capa");
  check("'capa para iphone 15': role=accessory", a.role === "accessory");
  check("'capa para iphone 15': target=iphone 15", a.compatibilityTarget === "iphone 15");

  const b = parseSearchIntent("iPhone 15");
  check("'iPhone 15': role=primary_product", b.role === "primary_product");
  check("'iPhone 15': sem target", b.compatibilityTarget === null);

  const c = parseSearchIntent("caixa para processador Ryzen");
  check("'caixa para processador Ryzen': object=caixa", c.object === "caixa");
  check("'caixa para processador Ryzen': role=accessory", c.role === "accessory");
  check("'caixa para processador Ryzen': target=processador Ryzen", c.compatibilityTarget === "processador Ryzen");

  const d = parseSearchIntent("processador Ryzen");
  check("'processador Ryzen': role=primary_product (sem 'para')", d.role === "primary_product");

  const e = parseSearchIntent("carregador for samsung");
  check("'carregador for samsung' (inglês): role=accessory", e.role === "accessory");
  check("'carregador for samsung': target=samsung", e.compatibilityTarget === "samsung");

  const f = parseSearchIntent("mouse gamer sem fio");
  check("'mouse gamer sem fio' (sem 'para'): role=primary_product", f.role === "primary_product");
}

console.log("\n[2] product -> ProductProfile");
{
  const p1 = buildProductProfile(product("Apple iPhone 13 128GB - Meia-noite"));
  check("iPhone real: role != accessory/media/toy/packaging", !["accessory", "media", "toy", "packaging"].includes(p1.role));

  const p2 = buildProductProfile(product("Capa Silicone Antichoque Compativel iPhone 13"));
  check("Capa real: role=accessory", p2.role === "accessory");

  const p3 = buildProductProfile(product("AMD Ryzen CPU Boxes ( Read Description )"));
  check("Caixa vazia: role=packaging", p3.role === "packaging");

  const p4 = buildProductProfile(product("ABRA O CORACAO E FECHE A GELADEIRA (MADE TO CRAVE) BY LYSA TERKEURST"));
  // sem marcador lexical de livro em português — limitação conhecida e documentada, não mascarada
  check("Livro PT sem marcador: role=unknown (limitação documentada)", p4.role === "unknown");

  const p5 = buildProductProfile(product("Mini Brands Mini Mini's Mini Geladeira Fill the Fridge"));
  check("Miniatura: role=toy", p5.role === "toy");

  const p6 = buildProductProfile(product("Geladeira Electrolux Frost Free 240 Litros"));
  check("Geladeira real: role=unknown (sem evidência de papel secundário)", p6.role === "unknown");
}

console.log("\n[3] SearchIntent x ProductProfile -> compatibility");
{
  // NOTA: buildProductProfile() só detecta papéis SECUNDÁRIOS (accessory/
  // packaging/media/toy) via evidência textual direta — não afirma
  // positivamente "primary_product" (isso exigiria a taxonomia de tipos de
  // QUERY_RULES, mantida em product-intent-filter.ts para não duplicar ~30
  // regras em dois lugares). Por isso um iPhone real aqui é `unknown`, e
  // nesta camada isolada (ausência ≠ contradição) o resultado é permissivo
  // por design — quem faz a rejeição final é o matching de tipo em
  // evaluateProductIntent (produção), coberto por
  // scripts/search-acceptance.test.ts com o pipeline completo.
  const intentAccessory = parseSearchIntent("capa para iphone");
  const profilePhone = buildProductProfile(product("Apple iPhone 13 128GB"));
  const profileCase = buildProductProfile(product("Capa Silicone Para iPhone 13"));
  const r1 = evaluateCompatibility(intentAccessory, profilePhone);
  check("[compat] capa-para-iphone x iPhone sem role positivo -> permissivo nesta camada (ausência != contradição)", r1.compatible === true);
  const r2 = evaluateCompatibility(intentAccessory, profileCase);
  check("[compat] capa-para-iphone x capa real -> compatível", r2.compatible === true);

  const intentPrimary = parseSearchIntent("iphone");
  const r3 = evaluateCompatibility(intentPrimary, profileCase);
  check("[compat] iphone x capa -> incompatível (capa não substitui o produto)", r3.compatible === false);
  const r4 = evaluateCompatibility(intentPrimary, profilePhone);
  check("[compat] iphone x iPhone real -> compatível", r4.compatible === true);

  const profileUnknown = buildProductProfile(product("Geladeira Electrolux Frost Free 240 Litros"));
  const r5 = evaluateCompatibility(intentAccessory, profileUnknown);
  check("[compat] ausência de evidência não é contradição (unknown permanece compatível)", r5.compatible === true);
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
if (failed > 0) process.exit(1);
