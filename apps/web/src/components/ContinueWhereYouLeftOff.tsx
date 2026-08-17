"use client";

/**
 * Release Candidate 1.0 (Objetivo 7) — "Continue de onde parou": últimas
 * pesquisas, comparações e favoritos reais (Memory Engine). Some sozinho
 * para quem nunca usou o app (sem histórico, sem inventar nada pra mostrar).
 */
import { useMemo } from "react";
import { useMemory } from "@/lib/memory-client";
import { brl } from "@/lib/format";
import { buildPassportInsights } from "@/lib/passport-insights";

interface Props {
  onPickSearch: (query: string) => void;
}

export function ContinueWhereYouLeftOff({ onPickSearch }: Props) {
  const snap = useMemory();
  const recentSearches = snap.history.slice(0, 3);
  const recentFavorites = snap.favorites.slice(0, 4);
  const hasComparisons = snap.comparisons.length > 0;

  // Fusion Shopping Passport™ (Missão Omega): o app percebe o projeto ativo
  // (ex.: montando um PC) só pelo histórico — determinístico, zero IA.
  const project = useMemo(() => buildPassportInsights(snap).find((i) => i.kind === "project_pc"), [snap]);

  if (recentSearches.length === 0 && recentFavorites.length === 0) return null;

  return (
    <section className="mt-8 w-full max-w-2xl animate-rise-in text-left">
      <h2 className="mb-3 text-center text-sm font-semibold muted">Continue de onde parou</h2>

      {project && project.kind === "project_pc" && (
        <div className="surface mx-auto mb-3 flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-left">
          <span className="text-lg" aria-hidden>🖥️</span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">{project.title}</div>
            <p className="text-xs muted">{project.detail}</p>
          </div>
          {project.suggestedQuery && (
            <button onClick={() => onPickSearch(project.suggestedQuery!)} className="btn-ghost shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-accent">
              Buscar
            </button>
          )}
        </div>
      )}

      {recentSearches.length > 0 && (
        <div className="mb-3 flex flex-wrap justify-center gap-2">
          {recentSearches.map((h) => (
            <button key={h.id} onClick={() => onPickSearch(h.query)} className="chip rounded-full px-3.5 py-1.5 text-sm">
              🔎 {h.query}
            </button>
          ))}
          {hasComparisons && <span className="chip rounded-full px-3.5 py-1.5 text-sm opacity-70">⚖️ {snap.comparisons.length} comparação(ões)</span>}
        </div>
      )}

      {recentFavorites.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {recentFavorites.map((f) => (
            <a
              key={f.product.id}
              href="/dashboard"
              className="surface flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs hover:opacity-90"
              title={f.product.title}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.lastImage} alt={f.product.title} className="h-6 w-6 rounded-md object-cover" loading="lazy" />
              <span className="max-w-[9rem] truncate">{f.product.title}</span>
              <span className="muted">{brl(f.lastPriceBRL)}</span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
