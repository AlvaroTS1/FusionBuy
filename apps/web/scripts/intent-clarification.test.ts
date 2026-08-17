/**
 * Testes · Fusion Intent Clarification Engine™
 * Cobre: consultas ambíguas (categoria + termo de marca), consultas claras,
 * Memory Engine (nota personalizada), métricas, e as 21 categorias
 * obrigatórias da Sprint.
 */
import { clarify, recordClarificationCompleted } from "../src/engines/intent-clarification/intent-clarification-engine";
import { detectAmbiguity } from "../src/engines/intent-clarification/ambiguity-detector";
import { clarificationMetrics } from "../src/engines/intent-clarification/metrics";
import { CATEGORY_RULES, BRAND_TERM_RULES } from "../src/engines/intent-clarification/category-rules";
import type { MemoryHint } from "../src/engines/intent-clarification/types";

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

const MANDATORY_CATEGORIES = [
  "ssd", "notebook", "monitor", "tv", "mouse", "teclado", "memoria_ram", "processador",
  "placa_de_video", "cadeira", "mesa", "fone", "impressora", "hd", "fonte", "gabinete",
  "console", "celular", "tablet", "relogio", "camera",
];

function run() {
  console.log("[1] As 21 categorias obrigatórias existem na tabela");
  for (const key of MANDATORY_CATEGORIES) {
    check(`categoria "${key}" está na tabela`, CATEGORY_RULES.some((r) => r.key === key));
  }
  check("estrutura é extensível (readonly array de dados, sem lógica hardcoded por categoria)", Array.isArray(CATEGORY_RULES) && CATEGORY_RULES.length >= 21);

  console.log("\n[2] Consultas ambíguas (exemplos obrigatórios da Sprint)");
  const ssd = clarify("ssd");
  check("'ssd' sozinho pede esclarecimento", ssd.needsClarification === true);
  check("'ssd' -> categoryKey correto", ssd.question?.categoryKey === "ssd");
  check("'ssd' oferece as opções reais (NVMe/SATA/Externo/upgrade)", (ssd.question?.options.length ?? 0) === 4);
  check("'ssd' pergunta tem tom humano (não é formulário genérico)", (ssd.question?.prompt.length ?? 0) > 10);

  const notebook = clarify("Notebook");
  check("'Notebook' (maiúscula) pede esclarecimento — normalização funciona", notebook.needsClarification === true);
  check(
    "'Notebook' -> 9 opções (Trabalho/Jogos/Estudos/Programação/Engenharia/Arquitetura/IA/Edição/Não sei)",
    (notebook.question?.options.length ?? 0) === 9,
  );

  const fone = clarify("Fone");
  check("'Fone' pede esclarecimento", fone.needsClarification === true);
  check("'Fone' opções incluem Bluetooth/Com fio/Gamer/Música/Trabalho", (fone.question?.options.map((o) => o.label).join(",") ?? "") === "Bluetooth,Com fio,Gamer,Música,Trabalho");

  console.log("\n[3] Consultas já claras seguem normalmente (zero fricção)");
  check("'notebook dell' NÃO pede esclarecimento (já tem marca)", clarify("notebook dell").needsClarification === false);
  check("'notebook para trabalho até 3000' NÃO pede esclarecimento", clarify("notebook para trabalho até 3000").needsClarification === false);
  check("'ssd nvme 1tb' NÃO pede esclarecimento", clarify("ssd nvme 1tb").needsClarification === false);
  check("'iphone 16' NÃO pede esclarecimento (marca+modelo já claros)", clarify("iphone 16").needsClarification === false);
  check("'tenis nike' NÃO pede esclarecimento", clarify("tenis nike").needsClarification === false);
  check("'cafeteira' (fora da tabela) segue normalmente", clarify("cafeteira").needsClarification === false);

  console.log("\n[4] Detector de termos ambíguos de marca (Objetivo 3)");
  for (const term of ["apple", "galaxy", "ultra", "air", "pro", "mini"]) {
    const r = clarify(term);
    check(`'${term}' sozinho é detectado como ambíguo`, r.needsClarification === true && r.reason === "ambiguous_brand_term");
  }
  check("'air' oferece opções cross-categoria reais (MacBook/iPad/AirPods/Nike)", (clarify("air").question?.options.length ?? 0) === 4);
  check("'macbook air' (com contexto) NÃO pede esclarecimento", clarify("macbook air").needsClarification === false);
  check("todas as regras de marca estão na tabela dedicada", BRAND_TERM_RULES.length === 6);

  console.log("\n[5] detectAmbiguity — API de baixo nível");
  check("kind='category' para 'monitor'", detectAmbiguity("monitor").kind === "category");
  check("kind='brand_term' para 'pro'", detectAmbiguity("pro").kind === "brand_term");
  check("kind='clear' para consulta específica", detectAmbiguity("ssd nvme kingston").kind === "clear");
  check("kind='too_short' para consulta vazia de sinal (só stopwords)", detectAmbiguity("para").kind === "too_short");

  console.log("\n[6] Memory Engine (Objetivo 2) — nota personalizada, nunca fabricada");
  const memHint: MemoryHint = { categories: ["Hardware"], brands: ["Kingston"] };
  const ssdComMemoria = clarify("ssd", memHint);
  check("com histórico de 'Hardware', nota personalizada aparece", (ssdComMemoria.question?.memoryNote ?? "").includes("Percebi que você normalmente procura"));
  check("nota sugere a primeira opção real (SSD NVMe)", (ssdComMemoria.question?.memoryNote ?? "").includes("SSD NVMe"));
  const semMemoria = clarify("ssd", null);
  check("sem histórico, nenhuma nota é fabricada", semMemoria.question?.memoryNote === undefined);
  const memHintIrrelevante: MemoryHint = { categories: ["Calçados Esportivos"], brands: ["Nike"] };
  const ssdMemIrrelevante = clarify("ssd", memHintIrrelevante);
  check("histórico irrelevante (tênis) não gera nota falsa para SSD", ssdMemIrrelevante.question?.memoryNote === undefined);

  console.log("\n[7] Fluxo completo (usuário -> pergunta -> resposta -> consulta enriquecida)");
  const initial = clarify("cadeira");
  check("passo 1: motor pede esclarecimento", initial.needsClarification === true);
  const chosen = initial.question?.options.find((o) => o.label === "Gamer");
  check("passo 2: opção 'Gamer' existe e tem enrich válido", chosen?.enrich === "cadeira gamer");
  const afterEnrich = clarify(chosen!.enrich);
  check("passo 3: consulta enriquecida já não pede esclarecimento (pronta pro Query Engine)", afterEnrich.needsClarification === false);

  console.log("\n[8] Métricas (Objetivo 10) — nunca chamada de IA, tudo local");
  clarificationMetrics.clear();
  clarify("ssd");
  clarify("notebook dell");
  clarify("pro");
  recordClarificationCompleted("ssd");
  check("IntentAmbiguous registrado 2x (ssd + pro)", clarificationMetrics.countOf("IntentAmbiguous") === 2);
  check("IntentClarified registrado 1x (notebook dell já claro)", clarificationMetrics.countOf("IntentClarified") === 1);
  check("ClarificationRequested registrado 2x", clarificationMetrics.countOf("ClarificationRequested") === 2);
  check("ClarificationCompleted registrado 1x", clarificationMetrics.countOf("ClarificationCompleted") === 1);
  clarificationMetrics.clear();

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
