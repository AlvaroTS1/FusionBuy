"use client";

import { brl } from "@/lib/format";
import { bestOffer, bestPrice, isPlaceholderUrl } from "@/engines/product-index/types";
import type { ResultProduct } from "@/lib/types";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { useT } from "@/i18n/context";
import type { Dictionary } from "@/i18n/dictionary-type";
import { comparisonNotice, offerPriceNotice } from "@/lib/price-notice";

interface Props {
  products: ResultProduct[];
  onClose: () => void;
  onRemove: (id: string) => void;
}

function attributeKeys(products: ResultProduct[]): string[] {
  const keys = new Set<string>();
  for (const p of products) for (const k of Object.keys(p.attributes)) keys.add(k);
  return Array.from(keys);
}

function savingsOf(p: ResultProduct): number {
  if (p.offers.length < 2) return 0;
  const prices = p.offers.map((o) => o.priceBRL);
  return Math.max(...prices) - Math.min(...prices);
}

interface ProCon {
  label: string;
  kind: "pro" | "con";
}

/**
 * Prós/Contras (Objetivo 3) — só sinais REAIS relativos ao grupo comparado ou
 * à própria oferta (preço, frete, parcelamento, avaliações). Nunca inventa
 * característica: quando não há sinal aplicável, a lista fica vazia e a UI
 * mostra "—".
 */
function prosConsFor(p: ResultProduct, all: ResultProduct[], dict: Dictionary): ProCon[] {
  const out: ProCon[] = [];
  if (all.length < 2) return out;
  const prices = all.map(bestPrice);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const ratedProducts = all.filter((x) => x.rating > 0);
  const maxRating = ratedProducts.length > 0 ? Math.max(...ratedProducts.map((x) => x.rating)) : 0;
  const offer = bestOffer(p);
  const price = bestPrice(p);

  if (minPrice < maxPrice && price === minPrice) out.push({ label: dict.compare.lowestPriceInGroup, kind: "pro" });
  if (minPrice < maxPrice && price === maxPrice) out.push({ label: dict.compare.mostExpensiveInGroup, kind: "con" });
  if (maxRating > 0 && p.rating === maxRating && ratedProducts.some((x) => x.rating !== maxRating)) {
    out.push({ label: dict.compare.bestRatedInGroup, kind: "pro" });
  }
  if (offer?.freeShipping) out.push({ label: dict.compare.freeShipping, kind: "pro" });
  if (offer?.installments) out.push({ label: dict.compare.installments(offer.installments), kind: "pro" });
  if (p.ratingCount > 0 && p.ratingCount < 20) out.push({ label: dict.compare.fewReviews, kind: "con" });

  return out;
}

interface Badge {
  icon: string;
  label: string;
  cls: string;
}

export function CompareModal({ products, onClose, onRemove }: Props) {
  // Foco inicial + Tab preso dentro do diálogo + Escape fecha + foco volta ao abrir (a11y).
  const dialogRef = useDialogA11y(onClose);
  const dict = useT();

  if (products.length === 0) return null;

  const keys = attributeKeys(products);
  // Trava contra comparação falsa: diz se é (comprovadamente) o mesmo produto.
  const identityNotice = comparisonNotice(dict, products);
  const prices = products.map(bestPrice);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const maxRating = Math.max(...products.map((p) => p.rating));
  const bestScoreId = [...products].sort((a, b) => (b._score ?? 0) - (a._score ?? 0))[0]?.id;
  const bestSavings = Math.max(...products.map(savingsOf));
  const maxSavingsId = bestSavings > 0 ? products.find((p) => savingsOf(p) === bestSavings)?.id : undefined;

  const badgesFor = (p: ResultProduct): Badge[] => {
    const out: Badge[] = [];
    if (p.id === bestScoreId) out.push({ icon: "🏆", label: dict.compare.best, cls: "bg-accent text-white" });
    if (bestPrice(p) === minPrice) out.push({ icon: "💰", label: dict.compare.cheapest, cls: "bg-emerald-500 text-white" });
    if (products.length > 1 && bestPrice(p) === maxPrice) out.push({ icon: "💎", label: dict.compare.premium, cls: "bg-indigo-500 text-white" });
    if (p.rating > 0 && p.rating === maxRating) out.push({ icon: "⭐", label: dict.compare.bestRated, cls: "bg-amber-500 text-white" });
    if (p.id === maxSavingsId) out.push({ icon: "📉", label: dict.compare.biggestSavings, cls: "bg-sky-500 text-white" });
    return out;
  };

  const cheapest = products.find((p) => bestPrice(p) === minPrice);
  const topRated = maxRating > 0 ? [...products].sort((a, b) => b.rating - a.rating)[0] : undefined;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-md outline-none sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={dict.compare.title}
    >
      <div
        className="glass max-h-[92vh] w-full max-w-4xl overflow-auto rounded-t-4xl sm:rounded-4xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="sticky top-0 z-10 glass rounded-t-4xl px-5 py-4">
          <div className="lumin-line -mx-5 mb-4 h-[2px]" />
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight">{dict.compare.title}</h2>
              <p className="text-xs muted">{dict.compare.subtitle}</p>
            </div>
            <button onClick={onClose} className="btn-ghost min-h-[44px] rounded-xl px-4 py-2 text-sm">
              {dict.common.close}
            </button>
          </div>

          {/* Resumo visual das diferenças */}
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {cheapest && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 font-medium text-emerald-600 dark:text-emerald-400">
                💰 {dict.compare.cheapest} · {brl(minPrice)}
              </span>
            )}
            {topRated && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-1 font-medium text-amber-600 dark:text-amber-400">
                ⭐ {dict.compare.bestRated} · {topRated.rating.toFixed(1)}
              </span>
            )}
            {maxSavingsId && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2.5 py-1 font-medium text-sky-600 dark:text-sky-400">
                📉 {dict.compare.biggestSavings}: {brl(bestSavings)}
              </span>
            )}
          </div>
          {identityNotice && (
            <p
              role="note"
              className={`mt-3 rounded-xl px-3 py-2 text-xs leading-snug ${identityNotice.tone === "ok" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/12 text-amber-800 dark:text-amber-200"}`}
            >
              {identityNotice.tone === "ok" ? "✓" : "⚠"} {identityNotice.text} {dict.price.finalAtStore}
            </p>
          )}
        </div>

        {/* Cards flutuantes lado a lado */}
        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          {products.map((p, i) => {
            const price = bestPrice(p);
            const isCheapest = price === minPrice;
            return (
              <div
                key={p.id}
                className="surface flex flex-col gap-3 rounded-3xl p-4 animate-rise-in"
                style={{ animationDelay: `${i * 70}ms` }}
              >
                <div className="flex flex-wrap gap-1.5">
                  {badgesFor(p).map((b) => (
                    <span key={b.label} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${b.cls}`}>
                      {b.icon} {b.label}
                    </span>
                  ))}
                </div>

                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.imageUrl}
                    alt={p.title}
                    className="h-32 w-full rounded-2xl object-cover shadow-[0_20px_36px_-16px_rgba(0,0,0,0.5)]"
                    loading="lazy"
                  />
                  <button
                    onClick={() => onRemove(p.id)}
                    className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full glass text-xs"
                    aria-label={dict.compare.removeFromCompare(p.title)}
                  >
                    ✕
                  </button>
                </div>

                <div className="line-clamp-2 text-sm font-semibold leading-snug">{p.title}</div>

                <div className="flex items-end justify-between">
                  <div className={`text-lg font-bold ${isCheapest ? "text-emerald-500" : ""}`}>{brl(price)}</div>
                  <div className="text-xs muted">
                    <span className="text-amber-500">★</span> {p.rating.toFixed(1)}
                  </div>
                </div>
                <div className="text-[11px] muted">{bestOffer(p)?.store ?? dict.compare.none}</div>
                {(() => {
                  const n = offerPriceNotice(dict, bestOffer(p));
                  return n ? <div className="text-[10.5px] leading-snug muted">ⓘ {n}</div> : null;
                })()}

                {keys.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {keys.slice(0, 6).map((k) =>
                      p.attributes[k] != null ? (
                        <span key={k} className="chip rounded-full px-2 py-0.5 text-[10px]">
                          <span className="muted">{k}:</span> {String(p.attributes[k])}
                        </span>
                      ) : null,
                    )}
                  </div>
                )}

                {(() => {
                  const pc = prosConsFor(p, products, dict);
                  const pros = pc.filter((x) => x.kind === "pro").map((x) => x.label);
                  const cons = pc.filter((x) => x.kind === "con").map((x) => x.label);
                  return (
                    <div className="space-y-1 text-[11px] leading-relaxed">
                      <div>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">{dict.compare.pros}</span>{" "}
                        <span className="muted">{pros.length > 0 ? pros.join(" · ") : dict.compare.none}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-rose-500">{dict.compare.cons}</span>{" "}
                        <span className="muted">{cons.length > 0 ? cons.join(" · ") : dict.compare.none}</span>
                      </div>
                      <div>
                        <span className="font-semibold">{dict.compare.whyRecommended}</span>{" "}
                        <span className="muted">{p._reason ?? dict.compare.none}</span>
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const buyUrl = p.resolvedPurchaseUrl ?? bestOffer(p)?.url ?? null;
                  return isPlaceholderUrl(buyUrl) ? (
                    <span className="mt-auto rounded-xl px-3 py-2 text-center text-xs font-medium muted opacity-60">{dict.common.linkUnavailable}</span>
                  ) : (
                    <a
                      href={buyUrl!}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary mt-auto rounded-xl px-3 py-2 text-center text-xs font-semibold"
                    >
                      {dict.common.buy}
                    </a>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
