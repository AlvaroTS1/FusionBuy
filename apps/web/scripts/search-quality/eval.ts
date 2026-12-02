/*
 * Avaliador de qualidade de busca (02/12/2026).
 *
 *   npx tsx scripts/search-quality/eval.ts <fixture.json> [--rerank] [--json out.json]
 *
 * Sem --rerank: mede a ordem EXATA que a API devolveu (antes, ou depois quando a
 * fixture foi capturada do código novo). Com --rerank: reaplica a ordenação nova
 * (lib/search-ordering) sobre os MESMOS candidatos da fixture, já sem as fontes
 * que deixaram a busca padrão do Brasil (eBay EUA) — isola o efeito do ranking.
 *
 * Métricas: precisão do 1º resultado (produto certo), 1º resultado certo E
 * brasileiro, % brasileiros e % com comissão no top 10, duplicidade no top 10
 * (mesmo GTIN ou mesma loja+título), buscas vazias, latência.
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { Product } from "../../src/engines/product-index/types";
import { sourceInfo } from "../../src/engines/connectors/source-info";
import { isSearchableInMarket } from "../../src/engines/connectors/registry";
import { orderAndFilterSearchResults } from "../../src/lib/search-ordering";
import { dropBudgetKeywords, stripBudget } from "../../src/lib/relevance-ranking";
import { normalizeGtin } from "../../src/engines/price-integrity/identity";
import { deaccentLower } from "../../src/engines/query/normalize";
import { validateResults } from "../../src/engines/search-quality";
import { extractKnowledge } from "../../src/engines/product-knowledge";

export interface Case { q: string; group: string; must: string; mustAlso?: string; mustNot?: string }
interface Discarded { id: string; title: string; reason: string }
interface FixtureCase { ms: number; error: string | null; effectiveQuery?: string | null; keywords: string[] | null; brand: string | null; results: Product[]; discarded?: Discarded[] }

/**
 * --refilter (Cobertura de Busca, 02/12/2026): candidatos = resultados +
 * DESCARTADOS da produção (a API devolve `qualityDiscarded` com id e título),
 * passados de novo pelo filtro de qualidade e pela ordenação do código atual,
 * como o discovery faz. Mede o efeito dos FILTROS; não mede a recuperação
 * (SQL), que só aparece com o catálogo real. Descartado vem sem preço:
 * recebe a mediana da busca (neutro), para não subir só por parecer barato.
 */
function fromDiscarded(d: Discarded, medianPrice: number): Product {
  const [connector, merchant] = d.id.split(":");
  return {
    id: d.id, title: d.title, description: "", brand: { id: "", name: "", slug: "" }, category: { id: "", name: "", slug: "" },
    imageUrl: "", attributes: {}, rating: 0, ratingCount: 0, popularity: 0,
    offers: [{ id: d.id, store: merchant ?? "", connector: connector || "awin-feed", priceBRL: medianPrice, url: "", inStock: true, freeShipping: false, installments: null } as any],
  };
}
function median(xs: number[]): number {
  if (!xs.length) return 1;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

const HERE = __dirname;
export const cases: Case[] = JSON.parse(readFileSync(join(HERE, "cases.json"), "utf8"));

const rx = (s?: string) => (s ? new RegExp(s, "i") : null);
export function isCorrect(c: Case, title: string): boolean {
  const t = title;
  if (!rx(c.must)!.test(t)) return false;
  if (c.mustAlso && !rx(c.mustAlso)!.test(t)) return false;
  if (c.mustNot && rx(c.mustNot)!.test(t)) return false;
  return true;
}
const isBR = (p: Product) => p.offers.some((o) => sourceInfo(o.connector).region === "BR");
const isMonetized = (p: Product) => p.offers.some((o) => sourceInfo(o.connector).monetized);

function dupCount(top: Product[]): number {
  const seen = new Set<string>();
  let d = 0;
  for (const p of top) {
    const g = normalizeGtin(String(p.attributes?.gtin ?? p.attributes?.ean ?? "") || null);
    const keys = [`t:${deaccentLower(p.offers[0]?.store ?? "")}::${deaccentLower(p.title).replace(/[^a-z0-9]+/g, " ").trim()}`];
    if (g) keys.push(`g:${g}`);
    if (keys.some((k) => seen.has(k))) d++;
    keys.forEach((k) => seen.add(k));
  }
  return d;
}

export interface CaseResult { q: string; group: string; n: number; top1: string | null; correct: boolean; correctBR: boolean; brTop10: number; monTop10: number; dupTop10: number; ms: number; rerankMs: number }

export function evaluate(fixture: { cases: Record<string, FixtureCase> }, rerank: boolean, refilter = false): CaseResult[] {
  return cases.map((c) => {
    const f = fixture.cases[c.q];
    let list: Product[] = f?.results ?? [];
    let rerankMs = 0;
    // Texto que a produção usa depois da reescrita ("Galaxy Watch" → "galaxy relógio").
    const text = f?.effectiveQuery || c.q;
    if (refilter) {
      const t0 = performance.now();
      const med = median(list.map((p) => p.offers[0]?.priceBRL ?? 0).filter((x) => x > 0));
      const pool = [...list, ...(f?.discarded ?? []).map((d) => fromDiscarded(d, med))]
        .map((p) => ({ ...p, offers: p.offers.filter((o) => isSearchableInMarket(o.connector)) }))
        .filter((p) => p.offers.length > 0);
      const know = extractKnowledge(text);
      const { kept } = validateResults({ category: know.category, brand: know.brand, text: stripBudget(text) }, pool);
      const kw = dropBudgetKeywords(f?.keywords ?? [], c.q);
      list = orderAndFilterSearchResults(kept, { text, brand: f?.brand ?? null, requiredTerms: kw }).results.map((r) => r.product);
      rerankMs = performance.now() - t0;
    } else if (rerank) {
      const t0 = performance.now();
      const candidates = list
        .map((p) => ({ ...p, offers: p.offers.filter((o) => isSearchableInMarket(o.connector)) }))
        .filter((p) => p.offers.length > 0);
      const kw = dropBudgetKeywords(f?.keywords ?? [], c.q);
      list = orderAndFilterSearchResults(candidates, { text, brand: f?.brand ?? null, requiredTerms: kw }).results.map((r) => r.product);
      rerankMs = performance.now() - t0;
    }
    const top = list.slice(0, 10);
    const first = list[0];
    const correct = Boolean(first && isCorrect(c, first.title));
    return {
      q: c.q, group: c.group, n: list.length, top1: first?.title ?? null,
      correct, correctBR: correct && isBR(first!),
      brTop10: top.length ? top.filter(isBR).length / top.length : 0,
      monTop10: top.length ? top.filter(isMonetized).length / top.length : 0,
      dupTop10: dupCount(top), ms: f?.ms ?? 0, rerankMs,
    };
  });
}

export function summarize(rs: CaseResult[]) {
  const withResults = rs.filter((r) => r.n > 0);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const ms = rs.map((r) => r.ms + r.rerankMs).sort((a, b) => a - b);
  return {
    cases: rs.length,
    top1Correct: rs.filter((r) => r.correct).length,
    top1CorrectBR: rs.filter((r) => r.correctBR).length,
    empty: rs.filter((r) => r.n === 0).length,
    pctBRTop10: avg(withResults.map((r) => r.brTop10)),
    pctMonetizedTop10: avg(withResults.map((r) => r.monTop10)),
    dupTop10: rs.reduce((a, r) => a + r.dupTop10, 0),
    latencyP50: ms[Math.floor(ms.length / 2)] ?? 0,
    latencyMax: ms[ms.length - 1] ?? 0,
    rerankMsMax: Math.max(0, ...rs.map((r) => r.rerankMs)),
  };
}

if (require.main === module) {
  const file = process.argv[2];
  const rerank = process.argv.includes("--rerank");
  const refilter = process.argv.includes("--refilter");
  const out = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
  const fixture = JSON.parse(readFileSync(file, "utf8"));
  const rs = evaluate(fixture, rerank, refilter);
  for (const r of rs) {
    console.log(`${r.correct ? (r.correctBR ? "OK  " : "OK* ") : "ERRO"} ${String(r.n).padStart(4)}  BR ${(r.brTop10 * 100).toFixed(0).padStart(3)}%  com ${(r.monTop10 * 100).toFixed(0).padStart(3)}%  dup ${r.dupTop10}  ${r.q}  →  ${(r.top1 ?? "(vazio)").slice(0, 70)}`);
  }
  const s = summarize(rs);
  console.log("\nRESUMO", JSON.stringify(s, null, 1));
  if (out) writeFileSync(out, JSON.stringify({ summary: s, cases: rs }, null, 1));
}
