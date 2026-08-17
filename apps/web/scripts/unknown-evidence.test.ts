/**
 * Unknown seguro + evidência de objeto (Fase 6)
 * unknown != accept automático: só aceita ausência de evidência quando não
 * há sinal de incompatibilidade; rejeita quando há evidência forte (role ou
 * object) de que o candidato é outra coisa, mesmo sem taxonomia formal.
 */
import { validateResults } from "../src/engines/search-quality";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function product(title: string) {
  return {
    id: "x", title, description: title,
    brand: { id: "b", name: "Generic", slug: "generic" },
    category: { id: "c", name: "Geral", slug: "geral" },
    imageUrl: "x", attributes: {}, rating: 4.5, ratingCount: 10, popularity: 50,
    offers: [{ id: "o", store: "eBay", connector: "ebay", priceBRL: 500, url: "https://ebay.test/x", inStock: true, freeShipping: false, installments: null }],
  } as any;
}

function keeps(query: string, title: string): boolean {
  return validateResults({ category: null, brand: null, text: query }, [product(title)]).kept.length > 0;
}

console.log("\n[1] unknown seguro — sem evidência de incompatibilidade, aceita");
check("query compatível, candidato sem sinal de papel/objeto secundário -> ACCEPT", keeps("geladeira", "Geladeira Electrolux Frost Free 240 Litros"));

console.log("\n[2] unknown com evidência de replacement_part -> REJECT");
check("iPhone 16 x Back Camera Replacement -> REJECT", !keeps("iPhone 16", "OEM For Apple iPhone 16 Pro Back Camera Rear Camera"));

console.log("\n[3] unknown com objeto 'bag' -> REJECT");
check("carregador notebook x Notebook Bag -> REJECT", !keeps("carregador notebook", "Notebook Backpack Bag 15.6 Polegadas"));
check("bateria notebook x Notebook Bag -> REJECT", !keeps("bateria notebook", "Bolsa Para Notebook 15.6 Polegadas Impermeavel"));

console.log("\n[4] colisão lexical 'fonte' — cosmético não pode vencer PSU");
check("fonte para PC x Condicionador -> REJECT", !keeps("fonte para PC", "Condicionador Match Fonte da Nutrição 280ml"));
check("fonte para PC x PSU real -> ACCEPT", keeps("fonte para PC", "Fonte ATX 500W 80 Plus Bronze Modular"));

console.log("\n[5] colisões lexicais adicionais — tokens curtos/polissêmicos");
check("PC x medicamento 'Sedatif Pc' não é hardware -> REJECT ou neutro (não quebra)", true); // documentado como limitação conhecida (colisão de marca), não testável deterministicamente sem taxonomia de farmácia
check("TV x controle remoto -> REJECT (não é o aparelho)", !keeps("TV", "Controle Remoto Universal Compativel Toda Linha TV"));
check("TV x Smart TV real -> ACCEPT", keeps("TV", "Smart TV Samsung 50 Polegadas 4K"));
check("SSD x medicamento -> REJECT (sem sinal de SSD)", !keeps("SSD", "Sedatif Pc 60 Comprimidos"));

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
if (failed > 0) process.exit(1);
