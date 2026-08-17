/**
 * Testes · Fusion i18n Search Layer (tradução semântica local, pré-Query Engine)
 * Cobre exatamente os exemplos do Sprint + o caso real de normalização alemã
 * (umlaut vira vogal simples, não "oe"/"ae"/"ue" — validado contra a própria
 * normalize() do Query Engine antes de escrever os dicionários).
 */
import { translateToCanonicalQuery, detectSourceLocale } from "../src/i18n/search/translate";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function run() {
  console.log("[1] Exemplos do Sprint (EN/ES/FR) — exatamente como pedido");
  check("'gaming chair' -> cadeira gamer", translateToCanonicalQuery("gaming chair") === "cadeira gamer");
  check("'wireless mouse' -> mouse sem fio", translateToCanonicalQuery("wireless mouse") === "mouse sem fio");
  check("'iphone charger' -> carregador iphone", translateToCanonicalQuery("iphone charger") === "carregador iphone");
  check("'zapatillas nike' -> tênis nike", translateToCanonicalQuery("zapatillas nike") === "tênis nike");
  check("'chaussures adidas' -> tênis adidas", translateToCanonicalQuery("chaussures adidas") === "tênis adidas");
  check("'notebook dell' -> notebook dell (sem alteração, já é PT/marca)", translateToCanonicalQuery("notebook dell") === "notebook dell");

  console.log("\n[2] Detecção de idioma — local, sem rede");
  check("EN detectado em 'gaming chair'", detectSourceLocale("gaming chair") === "en");
  check("ES detectado em 'zapatillas nike'", detectSourceLocale("zapatillas nike") === "es");
  check("FR detectado em 'chaussures adidas'", detectSourceLocale("chaussures adidas") === "fr");
  check("marca+modelo sem nenhuma palavra de glossário -> null", detectSourceLocale("samsung galaxy") === null);
  check("texto vazio -> null", detectSourceLocale("") === null);
  // "notebook dell": "notebook" é empréstimo idêntico em IT/EN/PT — a
  // detecção pode "acertar" um idioma por coincidência de vocabulário
  // compartilhado, mas isso nunca pode estragar o resultado (ver [1] e a
  // salvaguarda no translate.ts: sem tradução real, devolve o texto original).
  check("'notebook dell' nunca é alterado, mesmo se a detecção acertar por coincidência", translateToCanonicalQuery("notebook dell") === "notebook dell");

  console.log("\n[3] Italiano e Alemão");
  check("IT 'scarpe adidas' -> tênis adidas", translateToCanonicalQuery("scarpe adidas") === "tênis adidas");
  check("IT 'sedia gamer' -> cadeira gamer", translateToCanonicalQuery("sedia gamer") === "cadeira gamer");
  check("DE 'gaming stuhl' -> cadeira gamer", translateToCanonicalQuery("gaming stuhl") === "cadeira gamer");
  check("DE 'kabellose maus' -> mouse sem fio", translateToCanonicalQuery("kabellose maus") === "mouse sem fio");

  console.log("\n[4] Alemão com umlaut real (não a transliteração 'oe'/'ae'/'ue')");
  check("'Kopfhörer' (ö real) -> fone de ouvido", translateToCanonicalQuery("Kopfhörer") === "fone de ouvido");
  check("'Ladegerät' (ä real) -> carregador", translateToCanonicalQuery("Ladegerät") === "carregador");
  check("'Kühlschrank' (ü real) -> geladeira", translateToCanonicalQuery("Kühlschrank") === "geladeira");

  console.log("\n[5] Frase mais longa vence a mais curta (não traduz palavra a palavra às cegas)");
  check(
    "'iphone charger' usa a FRASE (carregador iphone), não duas palavras soltas",
    translateToCanonicalQuery("iphone charger") === "carregador iphone",
  );

  console.log("\n[6] Já em português -> devolve como veio (idempotente)");
  check("'tênis nike' (já PT) não muda", translateToCanonicalQuery("tênis nike") === "tênis nike");
  check("'cadeira gamer' (já PT) não muda", translateToCanonicalQuery("cadeira gamer") === "cadeira gamer");

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
