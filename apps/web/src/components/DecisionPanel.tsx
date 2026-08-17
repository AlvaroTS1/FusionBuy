"use client";

import { useState } from "react";
import { brl } from "@/lib/format";
import { bestOffer, bestPrice, isPlaceholderUrl, type Product } from "@/engines/product-index/types";
import type { DecisionPick, DecisionResult } from "@/engines/decision/types";
import type { PurchaseIntent } from "@/engines/intent/types";
import {
  computeTrustBadges,
  buildTrustChecklist,
  evaluateQuality,
  explainComparison,
  type MarketplaceSummary,
  type PerformanceTimings,
  type RecommendationAudit,
} from "@/engines/shopping-intelligence";
import { useT } from "@/i18n/context";
import type { Dictionary } from "@/i18n/dictionary-type";

interface Props {
  decision: DecisionResult;
  intent: PurchaseIntent;
  onSeeFull: () => void;
  /** Transparência (Objetivos 4/5/6): os mesmos candidatos que o Decision Engine analisou. */
  analyzedProducts?: Product[];
  /** Shopping Intelligence Engine (Objetivos 4/9) — todos opcionais e aditivos. */
  audit?: RecommendationAudit;
  marketplace?: MarketplaceSummary;
  timings?: PerformanceTimings;
}

// resolvedPurchaseUrl (Sprint 14): anexado pela API sobre o Product do motor —
// não faz parte do contrato do Decision Engine, só leitura estrutural aqui.
type ResolvedProduct = Product & { resolvedPurchaseUrl?: string | null };

/** Confiança na leitura do pedido — valor REAL vindo do Intent Engine. */
function confidenceLabel(c: number, dict: Dictionary): { label: string; pct: number; tone: string } {
  const pct = Math.round(c * 100);
  if (c >= 0.8) return { label: dict.decision.confidenceHigh, pct, tone: "text-emerald-500" };
  if (c >= 0.65) return { label: dict.decision.confidenceGood, pct, tone: "text-accent" };
  if (c >= 0.5) return { label: dict.decision.confidenceMedium, pct, tone: "text-amber-500" };
  return { label: dict.decision.confidenceModerate, pct, tone: "text-slate-400" };
}

function AlternativeCard({ pick, delay, dict }: { pick: DecisionPick; delay: number; dict: Dictionary }) {
  const offer = bestOffer(pick.product);
  return (
    <div className="surface flex flex-col gap-2 rounded-2xl p-3 animate-rise-in" style={{ animationDelay: `${delay}ms` }}>
      <span className="text-xs font-semibold text-accent">{pick.label}</span>
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={pick.product.imageUrl}
          alt={pick.product.title}
          className="h-16 w-16 shrink-0 rounded-xl object-cover shadow-[0_10px_20px_-8px_rgba(0,0,0,0.4)]"
          loading="lazy"
        />
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-medium">{pick.product.title}</p>
          <p className="text-sm font-bold">{brl(bestPrice(pick.product))}</p>
        </div>
      </div>
      <p className="text-xs leading-relaxed muted">{pick.justification}</p>
      {offer && !isPlaceholderUrl((pick.product as ResolvedProduct).resolvedPurchaseUrl ?? offer.url) && (
        <a
          href={(pick.product as ResolvedProduct).resolvedPurchaseUrl ?? offer.url}
          target="_blank"
          rel="noreferrer"
          className="btn-ghost mt-auto rounded-lg px-3 py-1.5 text-center text-xs font-medium"
        >
          {dict.decision.viewOffer}
        </a>
      )}
    </div>
  );
}

function Stat({ value, label, hint }: { value: string; label: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-[color:var(--hairline)] px-3 py-3 text-center backdrop-blur">
      <div className="text-xl font-bold tracking-tight">{value}</div>
      <div className="text-[11px] muted">{label}</div>
      {hint && <div className="mt-0.5 text-[10px] muted opacity-70">{hint}</div>}
    </div>
  );
}

export function DecisionPanel({ decision, intent, onSeeFull, analyzedProducts, audit, marketplace, timings }: Props) {
  const dict = useT();
  const [showWhy, setShowWhy] = useState(false);
  const [showAnalyzed, setShowAnalyzed] = useState(false);
  const main = decision.main;
  if (!main) return null;

  const product: Product = main.product;
  const offer = bestOffer(product);
  const analyzed = decision.considered + decision.eliminated.total;
  const conf = confidenceLabel(intent.confidence, dict);
  // Tempo economizado: ESTIMATIVA transparente sobre um numero REAL (produtos analisados).
  const estMinutes = Math.max(1, Math.round(analyzed * 0.5));
  // Só oferece "ver todos" se a lista batê-la exatamente com o número exibido
  // (Objetivo 5: nunca mostrar uma quantidade que o usuário não consiga ver).
  const canShowAnalyzed = Boolean(analyzedProducts && analyzedProducts.length === analyzed);

  // Shopping Intelligence Engine (Objetivos 3/5/7/10): selos e checklist só
  // aparecem se o próprio gate de qualidade aprovar o pick (nunca destaque
  // sem justificativa+evidência real e sem inconsistência).
  const candidatePool = analyzedProducts ?? [];
  const quality = evaluateQuality(main, candidatePool);
  const badges = quality.canHighlight ? computeTrustBadges(product, candidatePool, main.product.id) : [];
  const checklist = buildTrustChecklist(product, candidatePool, intent);
  const comparison = explainComparison(main, decision);

  return (
    <section className="mb-6 animate-rise-in">
      {/* Cabeçalho — recomendação da IA (não um alerta) */}
      <div className="mb-3 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <span className="relative grid h-7 w-7 place-items-center rounded-xl bg-gradient-to-br from-accent to-[color:var(--accent-2)] text-white shadow-[0_6px_18px_-6px_var(--glow)]">
            <span className="text-sm" aria-hidden>✦</span>
            <span className="absolute inset-0 rounded-xl bg-accent/40 blur-md animate-breathe" aria-hidden />
          </span>
          <div className="leading-tight">
            <div className="text-[10px] font-semibold uppercase tracking-wider muted">{dict.decision.aiRecommendation}</div>
            <h2 className="text-lg font-bold tracking-tight">{dict.decision.myChoice}</h2>
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full hairline px-2.5 py-1 text-xs backdrop-blur"
          title={dict.decision.confidence}
        >
          <span className="muted">{dict.decision.confidence}</span>
          <span className={`font-semibold ${conf.tone}`}>{conf.label}</span>
        </span>
      </div>

      {/* Card principal — flutuante, com linha luminosa no topo */}
      <div className="surface overflow-hidden rounded-3xl">
        <div className="lumin-line h-[2px] w-full" />
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
          <div className="relative shrink-0 self-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={product.imageUrl}
              alt={product.title}
              className="h-40 w-full rounded-2xl object-cover shadow-[0_24px_40px_-16px_rgba(0,0,0,0.5)] sm:h-40 sm:w-40"
              loading="lazy"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-gradient-to-r from-accent to-[color:var(--accent-2)] px-2.5 py-1 text-[11px] font-semibold text-white shadow-[0_6px_18px_-6px_var(--glow)]">
              {main.label}
            </span>

            {/* Selos de confiança (Objetivo 5) — só com critério objetivo por trás */}
            {badges.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {badges.map((b) => (
                  <span key={b.id} className="chip rounded-full px-2 py-0.5 text-[11px]" title={b.criterion}>
                    {b.emoji} {b.label}
                  </span>
                ))}
              </div>
            )}

            <h3 className="mt-2 text-lg font-semibold leading-snug">{product.title}</h3>
            <div className="mt-1 text-2xl font-bold tracking-tight">{brl(bestPrice(product))}</div>
            {offer && <div className="text-xs muted">{offer.store}{offer.freeShipping ? ` · ${dict.compare.freeShipping.toLowerCase()}` : ""}</div>}

            {/* Justificativa curta — direto do Decision Engine */}
            <p className="mt-3 text-sm leading-relaxed">{main.justification}</p>

            {/* Evidências (só aparecem se existirem) */}
            {main.evidence.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {main.evidence.map((e) => (
                  <span key={e} className="chip rounded-full px-2 py-0.5 text-[11px]">
                    {e}
                  </span>
                ))}
              </div>
            )}

            {/* Checklist de confiança (Objetivo 3) — nunca frase genérica, cada item é verificável */}
            <ul className="mt-3 space-y-1 text-xs">
              {checklist.map((item) => (
                <li key={item.label} className={item.met ? "text-emerald-500" : "muted opacity-60 line-through"}>
                  {item.met ? "✔" : "✘"} {item.label}
                </li>
              ))}
            </ul>

            {offer && !isPlaceholderUrl((product as ResolvedProduct).resolvedPurchaseUrl ?? offer.url) && (
              <a
                href={(product as ResolvedProduct).resolvedPurchaseUrl ?? offer.url}
                target="_blank"
                rel="noreferrer"
                className="btn-primary mt-4 w-fit rounded-xl px-5 py-2.5 text-sm font-semibold"
              >
                {dict.decision.buyThisChoice}
              </a>
            )}
          </div>
        </div>

        {/* Estatísticas da consultoria */}
        <div className="grid grid-cols-2 gap-3 border-t border-[color:var(--hairline)] p-4 sm:grid-cols-4 sm:p-5">
          <Stat value={String(analyzed)} label={dict.decision.productsAnalyzed} />
          <Stat value={String(decision.considered)} label={dict.decision.consideredCount} />
          <Stat value={String(decision.eliminated.total)} label={dict.decision.discardedCount} />
          <Stat value={dict.decision.timeSaved(estMinutes)} label={dict.decision.timeSavedLabel} hint={dict.decision.timeSavedHint(analyzed)} />
        </div>

        {/* Painel "Como chegamos nessa recomendação?" (Objetivo 4) — só com dados reais */}
        {audit && (
          <div className="grid grid-cols-2 gap-3 border-t border-[color:var(--hairline)] p-4 sm:grid-cols-4 sm:p-5">
            <Stat value={String(audit.found)} label={dict.decision.productsFound} />
            <Stat value={String(audit.duplicates)} label={dict.decision.duplicates} hint={dict.decision.duplicatesHint} />
            <Stat value={String(audit.excludedInconsistent)} label={dict.decision.excludedInconsistent} />
            <Stat value={String(audit.unavailable)} label={dict.decision.unavailable} />
          </div>
        )}

        {/* Performance real (Objetivo 9) + marketplace vencedor */}
        {(timings || marketplace?.winner) && (
          <div className="flex flex-wrap items-center gap-3 border-t border-[color:var(--hairline)] px-4 py-2 text-[11px] muted sm:px-5">
            {timings && <span>{dict.decision.decisionTiming(timings.totalMs, timings.intentMs, timings.searchMs)}</span>}
            {marketplace?.winner && <span>{dict.decision.winningStore(marketplace.winner)}</span>}
          </div>
        )}

        {/* Transparência (Objetivos 4/5/6): só aparece se o usuário puder ver de fato os itens contados acima. */}
        {canShowAnalyzed && (
          <div className="border-t border-[color:var(--hairline)] p-4 sm:p-5">
            <button onClick={() => setShowAnalyzed((v) => !v)} className="text-sm font-medium text-accent hover:underline">
              {showAnalyzed ? dict.decision.hide : dict.decision.viewAllOffers(analyzed)} →
            </button>
            {showAnalyzed && (
              <div className="mt-3 grid grid-cols-1 gap-2 animate-fade-in sm:grid-cols-2">
                {analyzedProducts!.map((p) => {
                  const o = bestOffer(p);
                  const buyUrl = (p as ResolvedProduct).resolvedPurchaseUrl ?? o?.url ?? null;
                  return (
                    isPlaceholderUrl(buyUrl) ? (
                      <div key={p.id} className="surface flex items-center gap-3 rounded-xl p-2 text-xs opacity-70">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.imageUrl} alt={p.title} className="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.title}</p>
                          <p className="muted">{o ? `${brl(bestPrice(p))} · ${o.store}` : dict.decision.noOffer}</p>
                        </div>
                      </div>
                    ) : (
                      <a
                        key={p.id}
                        href={buyUrl!}
                        target="_blank"
                        rel="noreferrer"
                        className="surface flex items-center gap-3 rounded-xl p-2 text-xs hover:opacity-90"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.imageUrl} alt={p.title} className="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.title}</p>
                          <p className="muted">{o ? `${brl(bestPrice(p))} · ${o.store}` : dict.decision.noOffer}</p>
                        </div>
                      </a>
                    )
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Alternativas */}
      {(decision.economic || decision.premium) && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {decision.economic && <AlternativeCard pick={decision.economic} delay={80} dict={dict} />}
          {decision.premium && <AlternativeCard pick={decision.premium} delay={160} dict={dict} />}
        </div>
      )}

      {/* Por que não escolhi os outros? */}
      <div className="mt-4 surface rounded-2xl">
        <button onClick={() => setShowWhy((v) => !v)} className="flex w-full items-center justify-between p-4 text-left text-sm font-medium">
          <span>{dict.decision.whyNotOthers}</span>
          <span className={`transition-transform ${showWhy ? "rotate-180" : ""}`}>⌄</span>
        </button>
        {showWhy && (
          <div className="border-t border-[color:var(--hairline)] px-4 py-3 text-sm animate-fade-in">
            {/* Objetivo 7: por que este produto venceu, com as mesmas evidências do card principal */}
            <p className="mb-3">
              ✅ <strong>{dict.decision.whyWon}</strong> {comparison.won.justification}
              {comparison.won.evidence.length > 0 && <span className="muted"> ({comparison.won.evidence.join(", ")})</span>}
            </p>
            {decision.eliminated.total > 0 ? (
              <ul className="space-y-2">
                {decision.eliminated.reasons.map((r) => (
                  <li key={r.reason} className="flex gap-2">
                    <span className="font-semibold text-rose-500">{r.count}</span>
                    <span className="muted">
                      {r.reason}
                      {r.examples.length > 0 && <span className="opacity-70"> — ex.: {r.examples.join(", ")}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                {dict.decision.noneDiscarded} {main.justification.charAt(0).toLowerCase() + main.justification.slice(1)}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Ver análise completa */}
      <div className="mt-4 text-center">
        <button onClick={onSeeFull} className="btn-ghost rounded-xl px-5 py-2.5 text-sm font-medium">
          {dict.search.viewFullAnalysis}
        </button>
      </div>
    </section>
  );
}
