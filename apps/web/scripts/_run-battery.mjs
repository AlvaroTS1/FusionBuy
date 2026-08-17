// Harness corrigido (Fase 6): batch de progresso, UMA notificação final,
// nunca uma por query. fetch() + JSON.stringify(), sem shell interpolation.
import fs from "node:fs";
import path from "node:path";

const SCRATCH = "C:/Users/Mano/AppData/Local/Temp/claude/C--Users-Mano/9063f060-ad06-43e0-a3b0-fe30735b67a4/scratchpad/battery-fase6";
fs.mkdirSync(SCRATCH, { recursive: true });

const classes = JSON.parse(fs.readFileSync(new URL("./_battery-classes.json", import.meta.url)));

const results = [];
const rows = [];
let i = 0;
const total = Object.values(classes).flat().length;
console.log(`Running ${total} queries...`);

for (const [className, queries] of Object.entries(classes)) {
  for (const q of queries) {
    i++;
    let data;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch("https://fusionbuy.atssistemas.ia.br/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ text: q }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      data = await res.json();
    } catch (e) {
      data = { error: String(e) };
      console.log(`  [${i}] TIMEOUT/ERROR on "${q}": ${e}`);
    }
    const top1 = data.results?.[0];
    const off = top1?.offers?.[0];
    const row = {
      i, class: className, query: q,
      rawTextEcho: data.intent?.rawText ?? null,
      found: data.sources?.found ?? {},
      final: data.results?.length ?? 0,
      top1: top1?.title ?? "NENHUM",
      conn: off?.connector ?? "-",
    };
    rows.push(row);
    if (i % 25 === 0 || i === total) console.log(`[${i}/${total}]`);
  }
}

fs.writeFileSync(path.join(SCRATCH, "_full.json"), JSON.stringify(rows, null, 2));
console.log("\nCompleted.");
console.log(`Wrote ${rows.length} results to ${SCRATCH}/_full.json`);
