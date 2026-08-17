/* Testes do Intelligent Query Engine (Sprint 6) + benchmark antes/depois. */
import { parseQuery } from "../src/engines/query/query-engine";
import { canonicalTokens, tokenSet, overlap } from "../src/engines/query/tokenizer";
import { wordsToNumber, extractBudget } from "../src/engines/query/numbers";
import { deaccentLower } from "../src/engines/query/normalize";
import { SEED_PRODUCTS } from "../src/data/seed-products";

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
const has = (arr: string[], v: string) => arr.includes(v);

function run() {
  console.log("\n[1] Substring insegura ELIMINADA (até ⊄ bateria)");
  const moto = tokenSet("Smartphone Motorola Moto G84 boa bateria camera");
  check("'ate' vira stopword (não é token)", !has(canonicalTokens("até 3000"), "ate"));
  check("consulta 'notebook até 3000' NÃO casa com produto de 'bateria'", overlap(canonicalTokens("notebook até 3000 reais"), moto) === 0);
  check("'bateria' continua sendo token do produto", moto.has("bateria"));

  console.log("\n[2] Acentos");
  check("'até' == 'ate' no orçamento", parseQuery("notebook até 3000").budgetMax === 3000 && parseQuery("notebook ate 3000").budgetMax === 3000);
  check("'televisão' normaliza p/ tv", has(canonicalTokens("televisão"), "tv"));

  console.log("\n[3] Plural");
  check("'notebooks' -> notebook", has(canonicalTokens("dois notebooks"), "notebook"));
  check("'geladeiras' -> geladeira", has(canonicalTokens("geladeiras"), "geladeira"));
  check("'tênis' invariável", has(canonicalTokens("tênis"), "tenis"));

  console.log("\n[4] Sinônimos (sem GPT)");
  check("laptop -> notebook", has(canonicalTokens("laptop"), "notebook"));
  check("computador portátil -> notebook", has(canonicalTokens("computador portátil"), "notebook"));
  check("smart tv -> tv", has(canonicalTokens("smart tv"), "tv"));
  check("celular -> smartphone", has(canonicalTokens("celular"), "smartphone"));
  check("running shoe -> tenis", has(canonicalTokens("running shoe"), "tenis"));

  console.log("\n[5] Maiúsculas / minúsculas");
  check("'NOTEBOOK Gamer' -> [notebook, gamer]", has(canonicalTokens("NOTEBOOK Gamer"), "notebook") && has(canonicalTokens("NOTEBOOK Gamer"), "gamer"));

  console.log("\n[6] Pontuação");
  check("'notebook, p/ trabalho!!!' limpa pontuação", JSON.stringify(canonicalTokens("notebook, para trabalho!!!")) === JSON.stringify(["notebook", "trabalho"]));

  console.log("\n[7] Emoji");
  check("'tênis 👟 corrida 🏃' -> [tenis, corrida]", JSON.stringify(canonicalTokens("tênis 👟 corrida 🏃")) === JSON.stringify(["tenis", "corrida"]));

  console.log("\n[8] Palavras compostas");
  check("'smart tv 4k' contém tv e 4k", has(canonicalTokens("smart tv 4k"), "tv") && has(canonicalTokens("smart tv 4k"), "4k"));

  console.log("\n[9] Números por extenso");
  check("'três mil' = 3000", wordsToNumber(["tres", "mil"]) === 3000);
  check("'mil e quinhentos' = 1500", wordsToNumber(["mil", "e", "quinhentos"]) === 1500);
  check("'dois mil e quinhentos' = 2500", wordsToNumber(["dois", "mil", "e", "quinhentos"]) === 2500);
  check("orçamento 'até três mil reais' = 3000", extractBudget("notebook até três mil reais").max === 3000);

  console.log("\n[10] Entidades");
  const e = parseQuery("Tênis Nike preto masculino para corrida até 500 reais");
  check("categoria = Calçados Esportivos", e.category === "Calçados Esportivos");
  check("marca = Nike", e.brand === "Nike");
  check("cor = preto", e.color === "preto");
  check("gênero = masculino", e.gender === "masculino");
  check("esporte = corrida", e.sport === "corrida");
  check("orçamento = 500", e.budgetMax === 500);
  check("tokens não contêm ruído (reais/ate/500)", !has(e.tokens, "ate") && !has(e.tokens, "reais") && !has(e.tokens, "500"));

  console.log("\n[11] Casos ambíguos");
  check("'ps5' -> playstation", has(canonicalTokens("quero uma tv para ps5"), "playstation"));
  const amb = parseQuery("computador para jogos");
  check("'computador' isolado NÃO vira notebook (evita falso)", !has(amb.tokens, "notebook"));
  check("uso 'jogos' detectado", amb.use === "jogos");

  // ---------------- BENCHMARK ANTES/DEPOIS ----------------
  console.log("\n[BENCHMARK] Precisão antes (substring) x depois (token)");

  // Reproduz o comportamento ANTIGO: keywords sem normalizar acento no stopword +
  // casamento por substring (includes).
  const OLD_STOP = new Set(["quero", "um", "uma", "de", "para", "pra", "por", "com", "sem", "ate", "e", "o", "a", "os", "as", "no", "na", "em", "que", "reais", "real"]);
  const oldKeywords = (text: string) =>
    text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !OLD_STOP.has(w) && !/^\d+$/.test(w));
  const oldHay = (p: (typeof SEED_PRODUCTS)[number]) => deaccentLower([p.title, p.description, p.brand.name, p.category.name, Object.values(p.attributes).join(" ")].join(" "));
  const oldMatch = (query: string) => {
    const kws = oldKeywords(query).map(deaccentLower);
    return SEED_PRODUCTS.filter((p) => { const h = oldHay(p); return kws.some((k) => h.includes(k)); }).map((p) => p.id);
  };
  const newMatch = (query: string) => {
    const qt = canonicalTokens(query);
    return SEED_PRODUCTS.filter((p) => overlap(qt, tokenSet([p.title, p.description, p.brand.name, p.category.name, Object.values(p.attributes).join(" ")].join(" "))) > 0).map((p) => p.id);
  };

  const cases: Array<{ q: string; prefix: string }> = [
    { q: "notebook para trabalho até 3000 reais", prefix: "p-notebook-" },
    { q: "tênis para corrida até 500 reais", prefix: "p-tenis-" },
    { q: "geladeira frost free", prefix: "p-geladeira-" },
    { q: "fone bluetooth", prefix: "p-fone-" },
    { q: "smart tv para playstation", prefix: "p-tv-" },
  ];

  let oldFP = 0, newFP = 0, oldTP = 0, newTP = 0;
  for (const c of cases) {
    const relevant = (id: string) => id.startsWith(c.prefix);
    const o = oldMatch(c.q), n = newMatch(c.q);
    const ofp = o.filter((id) => !relevant(id)).length, nfp = n.filter((id) => !relevant(id)).length;
    oldFP += ofp; newFP += nfp;
    oldTP += o.filter(relevant).length; newTP += n.filter(relevant).length;
    console.log(`  "${c.q}"`);
    console.log(`     antes: ${o.length} match, ${ofp} falso(s)-positivo(s) ${ofp ? "-> " + o.filter((id) => !relevant(id)).join(",") : ""}`);
    console.log(`     depois: ${n.length} match, ${nfp} falso(s)-positivo(s)`);
  }
  const oldPrec = oldTP / (oldTP + oldFP);
  const newPrec = newTP / (newTP + newFP);
  console.log(`  PRECISÃO antes: ${(oldPrec * 100).toFixed(1)}% | depois: ${(newPrec * 100).toFixed(1)}%`);
  check("falsos-positivos reduzidos a zero", newFP === 0);
  check("precisão melhorou", newPrec > oldPrec);

  // Micro-benchmark de desempenho do novo matcher.
  const t0 = Date.now();
  const ITER = 5000;
  for (let i = 0; i < ITER; i++) newMatch("notebook para trabalho até 3000 reais");
  const perMs = (Date.now() - t0) / ITER;
  console.log(`  desempenho novo matcher: ${perMs.toFixed(4)} ms/consulta (${ITER} iterações sobre ${SEED_PRODUCTS.length} produtos)`);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
