#!/usr/bin/env node
/**
 * Bateria de recuperação (diagnóstico 01/12/2026 — docs/DIAGNOSTICO_FUSION_BUY.md)
 * As 17 buscas reais do diagnóstico, transformadas em teste de regressão com
 * metas. Chama /api/search de um ambiente (local ou produção); NUNCA clica em
 * link de afiliado (só lê o JSON), então não gera clique artificial na Awin.
 *
 * Uso:
 *   node scripts/recovery-battery.mjs                       # http://localhost:3000
 *   node scripts/recovery-battery.mjs https://fusionbuy.atssistemas.ia.br
 *
 * Metas (Semana 1):
 *   - buscas vazias            < 5%   (informativo enquanto faltarem fontes BR p/ notebook/relógio)
 *   - topo relevante E monetizável > 70%
 *   - topo vindo de importado (eBay) = 0 quando existe oferta nacional
 *   - duplicados (mesma loja + título) = 0
 */
const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const TIMEOUT_MS = 45_000;
const INTERNATIONAL = new Set(["ebay", "aliexpress"]);

// `top`: regex que o título do 1º resultado precisa satisfazer para ser "relevante".
const CASES = [
  { q: "relógio esportivo resistente à água até R$ 500", top: /rel[oó]gio|watch/i },
  { q: "tênis de corrida até R$ 500", top: /t[eê]nis|running|corrida/i },
  { q: "notebook para trabalho até R$ 3.000", top: /notebook|laptop/i },
  { q: "fone bluetooth com bateria boa", top: /fone|headphone|earbud|headset/i },
  { q: "PlayStation 5", top: /playstation|ps5/i },
  { q: "iPhone 15", top: /iphone\s*15/i },
  { q: "capa para iPhone 15", top: /capa|case|capinha/i },
  { q: "air fryer", top: /air\s*fryer|fritadeira/i },
  { q: "smart TV 50 polegadas", top: /tv|televis/i },
  { q: "RTX 4060", top: /4060/i },
  { q: "cadeira gamer", top: /cadeira|chair/i },
  { q: "perfume masculino", top: /perfume|eau de|col[oô]nia/i },
  { q: "furadeira", top: /furadeira|drill/i },
  { q: "liquidificador", top: /liquidificador|blender/i },
  { q: "smartwatch", top: /smart\s*watch|rel[oó]gio inteligente/i },
  { q: "tênis Nike masculino", top: /t[eê]nis.*nike|nike.*t[eê]nis|nike/i },
  { q: "fritadeira elétrica mondial", top: /fritadeira|air\s*fryer/i },
];

const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function search(q) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const t0 = Date.now();
  try {
    const res = await fetch(`${BASE}/api/search`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: q }),
      signal: ctrl.signal,
    });
    const json = await res.json();
    return { ok: res.ok, status: res.status, json, ms: Date.now() - t0 };
  } catch (err) {
    return { ok: false, status: 0, json: null, ms: Date.now() - t0, err: String(err) };
  } finally {
    clearTimeout(timer);
  }
}

const rows = [];
for (const c of CASES) {
  const r = await search(c.q);
  const results = r.json?.results ?? [];
  const top = results[0];
  const topConnector = top?.offers?.[0]?.connector ?? null;
  const topImport = topConnector ? INTERNATIONAL.has(topConnector) : false;
  const hasDomestic = results.some((p) => !(p.offers ?? []).every((o) => INTERNATIONAL.has(o.connector)));
  const keys = results.map((p) => `${norm(p.offers?.[0]?.store ?? "")}::${norm(p.title ?? "")}`);
  const dups = keys.length - new Set(keys).size;
  const relevant = Boolean(top && c.top.test(top.title ?? ""));
  rows.push({
    q: c.q, ok: r.ok, n: results.length, ms: r.ms, top: top?.title?.slice(0, 60) ?? "—",
    src: topConnector ?? "—", relevant, monetizable: Boolean(top) && !topImport,
    importOnTopWithDomestic: topImport && hasDomestic, dups, err: r.err ?? (r.ok ? null : `HTTP ${r.status}`),
  });
  process.stdout.write(".");
}
console.log("\n");
console.table(rows.map((x) => ({ busca: x.q.slice(0, 34), n: x.n, s: (x.ms / 1000).toFixed(1), fonte: x.src, relevante: x.relevant ? "sim" : "NÃO", comissao: x.monetizable ? "sim" : "não", dup: x.dups, topo: x.top })));

const total = rows.length;
const pct = (n) => `${((n / total) * 100).toFixed(0)}%`;
const errors = rows.filter((x) => x.err);
const empty = rows.filter((x) => x.n === 0).length;
const good = rows.filter((x) => x.relevant && x.monetizable).length;
const importTop = rows.filter((x) => x.importOnTopWithDomestic).length;
const dups = rows.reduce((s, x) => s + x.dups, 0);

console.log(`Ambiente: ${BASE}`);
console.log(`Erros HTTP/rede:                 ${errors.length}${errors.length ? " -> " + errors.map((e) => `${e.q} (${e.err})`).join("; ") : ""}`);
console.log(`Buscas vazias:                   ${empty}/${total} (${pct(empty)})   meta < 5%`);
console.log(`Topo relevante E com comissão:   ${good}/${total} (${pct(good)})   meta > 70%`);
console.log(`Importado no topo c/ oferta BR:  ${importTop}                meta 0`);
console.log(`Duplicados (loja+título):        ${dups}                meta 0`);

// Metas DURAS desta semana (o que o código desta rodada controla). "Vazias" e
// "> 70%" dependem também de novas fontes BR (Semanas 2–4): ficam informativas.
const hardFail = errors.length > 0 || importTop > 0 || dups > 0;
console.log(hardFail ? "\nRESULTADO: FALHOU (metas duras)" : "\nRESULTADO: OK nas metas duras");
process.exit(hardFail ? 1 : 0);
