"use client";

import { useRef, useState } from "react";
import { brl } from "@/lib/format";
import { bestOffer, bestPrice, isPlaceholderUrl } from "@/engines/product-index/types";
import { isOfficialStore } from "@/lib/commercial-preference";
import { badgeClass, offerLine, type Badge } from "@/lib/badges";
import type { ResultProduct } from "@/lib/types";
import { useT } from "@/i18n/context";
import { offerPriceNotice } from "@/lib/price-notice";

interface Props {
  product: ResultProduct;
  badge?: Badge;
  isFavorite: boolean;
  isComparing: boolean;
  index?: number;
  onToggleFavorite: (id: string) => void;
  onToggleCompare: (id: string) => void;
}

export function ProductCard({
  product,
  badge,
  isFavorite,
  isComparing,
  index = 0,
  onToggleFavorite,
  onToggleCompare,
}: Props) {
  const dict = useT();
  const [pop, setPop] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const offer = bestOffer(product);
  const price = bestPrice(product);
  // Preço é uma observação, não uma promessa: avisa quando depende de condições da loja.
  const priceNotice = offerPriceNotice(dict, offer);

  const handleFav = () => {
    if (!isFavorite) {
      setPop(true);
      setTimeout(() => setPop(false), 450);
    }
    onToggleFavorite(product.id);
  };

  // Iluminação + leve inclinação 3D acompanhando o mouse (só estilo, sem re-render).
  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    el.style.setProperty("--ry", `${(px - 0.5) * 4}deg`);
    el.style.setProperty("--rx", `${-(py - 0.5) * 4}deg`);
  };
  const onLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  return (
    <div className="card3d-wrap h-full" onMouseMove={onMove} onMouseLeave={onLeave}>
      <article
        ref={cardRef}
        className="card3d surface flex h-full flex-col rounded-3xl animate-cascade"
        style={{ animationDelay: `${Math.min(index, 10) * 60}ms` }}
      >
        <div className="card3d-light" />

        <div className="card3d-media relative overflow-hidden rounded-t-3xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={product.imageUrl} alt={product.title} loading="lazy" className="h-44 w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />

          {badge && (
            <span
              className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur ${badgeClass(
                badge.tone,
              )}`}
            >
              <span aria-hidden>{badge.icon}</span>
              {badge.label}
            </span>
          )}

          <button
            aria-label={isFavorite ? `Remover ${product.title} dos favoritos` : `Salvar ${product.title} nos favoritos`}
            aria-pressed={isFavorite}
            onClick={handleFav}
            className={`absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full glass text-base transition-transform hover:scale-110 ${
              pop ? "animate-heart-pop" : ""
            }`}
          >
            <span className={isFavorite ? "" : "opacity-70"}>{isFavorite ? "❤️" : "🤍"}</span>
          </button>
        </div>

        <div className="relative z-[4] flex flex-1 flex-col gap-2 p-4">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{product.title}</h3>
          <div className="flex items-center gap-1.5 text-xs muted">
            <span>{product.brand.name}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-0.5">
              <span className="text-amber-500">★</span>
              {product.rating.toFixed(1)}
            </span>
            <span className="opacity-60">({product.ratingCount.toLocaleString("pt-BR")})</span>
          </div>

          <div className="mt-auto pt-1">
            <div className="text-xl font-bold tracking-tight">{brl(price)}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs muted">
              {/* Loja Oficial (Objetivo 7): SÓ quando a oferta vem do feed do
                  próprio merchant (Awin) — nunca uma badge fabricada. */}
              {isOfficialStore(product) && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  🏬 {dict.common.officialStore}
                </span>
              )}
              <span>{offerLine(product)}</span>
            </div>
            {priceNotice && <div className="mt-1 text-[10.5px] leading-snug muted">ⓘ {priceNotice}</div>}
            {product._reason && <div className="mt-1 text-[11px] font-medium text-accent">{product._reason}</div>}
          </div>

          <div className="mt-3 flex items-center gap-2">
            {(() => {
              const buyUrl = product.resolvedPurchaseUrl ?? offer?.url ?? null;
              // Objetivo 11: nunca um botão Comprar para link falso/placeholder.
              return isPlaceholderUrl(buyUrl) ? (
                <span className="flex-1 rounded-xl px-3 py-2.5 text-center text-sm font-medium muted opacity-60">{dict.common.linkUnavailable}</span>
              ) : (
                <a
                  href={buyUrl!}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${dict.common.buy} ${product.title} — ${brl(price)}`}
                  className="btn-primary flex min-h-[44px] flex-1 items-center justify-center rounded-xl px-3 py-2.5 text-center text-sm font-semibold"
                >
                  {dict.common.buy}
                </a>
              );
            })()}
            <button
              onClick={() => onToggleCompare(product.id)}
              aria-pressed={isComparing}
              aria-label={isComparing ? `${dict.common.remove} ${product.title}` : `${dict.common.compare} ${product.title}`}
              className={`min-h-[44px] rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                isComparing ? "bg-accent/10 text-accent ring-1 ring-accent" : "btn-ghost"
              }`}
            >
              {isComparing ? dict.common.comparing : dict.common.compare}
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
