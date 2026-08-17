"use client";

import { brl } from "@/lib/format";
import { bestPrice } from "@/engines/product-index/types";
import type { RuleAdvisorResult } from "@/engines/advisor";
import type { ResultProduct } from "@/lib/types";
import { useT } from "@/i18n/context";

/**
 * Fusion Buy Advisor (plano gratuito) — cartões/checklist 100% determinísticos,
 * calculados no servidor sem IA. Aparecem ANTES do grid de produtos.
 */
export function AdvisorCards({ advisor, products }: { advisor: RuleAdvisorResult; products: ResultProduct[] }) {
  const dict = useT();
  const byId = new Map(products.map((p) => [p.id, p]));

  if (advisor.cards.length === 0 && advisor.checklist.length === 0 && advisor.highlights.length === 0) return null;

  return (
    <section className="mb-5 space-y-3">
      {advisor.cards.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {advisor.cards.map((card, i) => {
            const product = byId.get(card.productId);
            if (!product) return null;
            return (
              <div
                key={card.id}
                className="surface flex items-center gap-3 rounded-2xl p-3 animate-rise-in"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={product.imageUrl} alt={product.title} className="h-12 w-12 shrink-0 rounded-xl object-cover" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-accent">
                    <span aria-hidden>{card.icon}</span> {card.label}
                  </div>
                  <p className="truncate text-sm font-medium">{product.title}</p>
                  <p className="text-xs muted">{brl(bestPrice(product))} · {card.reason}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {advisor.checklist.length > 0 && (
        <div className="surface rounded-2xl p-4 animate-rise-in">
          <p className="mb-2 text-xs font-semibold muted">{dict.advisor.checklistTitle}</p>
          <ul className="flex flex-wrap gap-2">
            {advisor.checklist.map((item) => (
              <li key={item.key} className="chip flex items-center gap-1.5 rounded-full px-3 py-1 text-xs">
                <span className="text-emerald-500" aria-hidden>✓</span> {item.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {advisor.highlights.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {advisor.highlights.map((h) => (
            <span key={h.label} className="chip rounded-full px-3 py-1 text-xs font-medium">
              {dict.advisor.highlightFound(h.label, h.productIds.length)}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
