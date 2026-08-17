/**
 * Text Match · Suíte adversarial GERADA da própria taxonomia (Auditoria
 * Estrutural de Matching).
 *
 * Não testa exemplos escolhidos à mão ("rap"/"mae"). Para CADA termo
 * registrado em MEDIA_MARKERS, GLOBAL_ACCESSORY_TERMS e nas regras de tipo
 * (QUERY_RULES: trigger/positive/negative), gera automaticamente:
 *   1) uma palavra-armadilha que CONTÉM o termo como substring, mas colada
 *      (sem fronteira real) — deve dar FALSE;
 *   2) o mesmo termo isolado, com fronteira real (espaços) — deve dar TRUE.
 * Isso cobre a CLASSE inteira de falha (qualquer termo curto colidindo com
 * uma palavra maior), não uma lista fixa — se alguém adicionar um termo novo
 * a qualquer uma dessas listas amanhã, esta suíte testa automaticamente sem
 * precisar de mais nenhuma linha de teste manual.
 */
import { hasWord } from "../src/engines/query/text-match";
import { MEDIA_MARKERS } from "../src/engines/search-quality";
import { GLOBAL_ACCESSORY_TERMS, QUERY_RULES } from "../src/engines/search-quality/product-intent-filter";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed++;
  else { failed++; console.log(`  FAIL · ${name}`); }
}

// Só termos de UMA palavra (sem espaço/hífen) entram no gerador de armadilha
// colada — termos de frase ("hip-hop", "camera lens") já têm fronteira
// interna própria e não fazem sentido "coladas" da mesma forma.
function isSingleWordTerm(term: string): boolean {
  return /^[a-z0-9]+$/i.test(term);
}

function collectAllTerms(): Set<string> {
  const all = new Set<string>();
  for (const t of MEDIA_MARKERS) all.add(t);
  for (const t of GLOBAL_ACCESSORY_TERMS) all.add(t);
  for (const rule of QUERY_RULES) {
    for (const t of rule.trigger) all.add(t);
    for (const t of rule.positive) all.add(t);
    for (const t of rule.negative) all.add(t);
  }
  return all;
}

const ALL_TERMS = Array.from(collectAllTerms()).filter(isSingleWordTerm).filter((t) => t.length >= 2);

console.log(`\n[1] Gerado ${ALL_TERMS.length} termos de palavra única de MEDIA_MARKERS + GLOBAL_ACCESSORY_TERMS + QUERY_RULES (trigger/positive/negative)`);

console.log("\n[2] Armadilha colada — termo grudado em letras antes/depois NUNCA deve casar");
// Termos PURAMENTE numéricos (ex.: "2280", form factor de SSD) são código de
// spec, não palavra natural — por design, hasWord permite uma letra colada
// do lado de um dígito (é exatamente o que faz "RTX4060"/"DDR4L" funcionarem,
// requisito explícito da sprint). Não são vulneráveis à MESMA classe de
// colisão que "rap"/"mae" (palavras dentro de palavras maiores).
const wordTerms = ALL_TERMS.filter((t) => !/^\d+$/.test(t));
let trapChecks = 0;
for (const term of wordTerms) {
  // duas armadilhas por termo: letras coladas ANTES e DEPOIS (cobre prefixo
  // e sufixo colidindo, como "graphics" contém "rap" no MEIO).
  const trapBefore = `xzq${term}`;
  const trapAfter = `${term}zqx`;
  const trapMiddle = `xz${term}qx`;
  trapChecks += 3;
  check(`"${trapBefore}" não deve conter "${term}" colado`, hasWord(trapBefore, term) === false);
  check(`"${trapAfter}" não deve conter "${term}" colado`, hasWord(trapAfter, term) === false);
  check(`"${trapMiddle}" não deve conter "${term}" colado`, hasWord(trapMiddle, term) === false);
}
console.log(`  ${trapChecks} armadilhas testadas`);

console.log("\n[3] Ocorrência real — termo isolado com fronteira de verdade SEMPRE deve casar");
let realChecks = 0;
for (const term of ALL_TERMS) {
  const real = `produto exemplo ${term} categoria teste`;
  realChecks++;
  check(`"${term}" isolado em texto real deve ser encontrado`, hasWord(real, term) === true);
}
console.log(`  ${realChecks} ocorrências reais testadas`);

console.log("\n[4] Casos historicamente confirmados em produção (regressão específica)");
check('"rap" não casa em "graphics" (bug real: RTX/GPU sumiam)', hasWord("graphics video cards", "rap") === false);
check('"mae" não casa em "maestro" (bug real: placa-mãe poluída)', hasWord("chuteira nike tiempo maestro elite", "mae") === false);
check('"mae" casa em "placa mae" real', hasWord("placa mae asus rog", "mae") === true);
check('"rap" casa em "hip-hop rap music" real', hasWord("album de hip-hop rap music", "rap") === true);

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam (total: ${passed + failed} asserções, ${ALL_TERMS.length} termos únicos da taxonomia)\n`);
if (failed > 0) process.exit(1);
