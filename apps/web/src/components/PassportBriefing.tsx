"use client";

/**
 * Fusion Shopping Passport™ · Briefing (Missão Omega)
 * O painel que faz o app parecer VIVO — todo o conteúdo vem dos motores e da
 * memória existentes, zero IA:
 *   - Insights determinísticos (passport-insights): projeto de PC, retomar,
 *     coleções, perfil aprendido.
 *   - Radar de preço REAL: hidrata os favoritos via /api/products (endpoint
 *     que já existia) e compara o preço atual com o preço salvo no favorito.
 *     Queda de verdade → aparece. Sem dado → não inventa.
 *
 * Plano gratuito: vê o primeiro insight (prova de valor) + o que o Passport
 * faria com o resto. Assinante: briefing completo + radar.
 */
import { useEffect, useMemo, useState } from "react";
import { brl } from "@/lib/format";
import { memory, useMemory } from "@/lib/memory-client";
import { usePassport, capturePassportActivation } from "@/lib/passport";
import { buildPassportInsights, type PassportInsight } from "@/lib/passport-insights";
import { bestPrice, type Product } from "@/engines/product-index/types";

interface PriceCheck {
  id: string;
  title: string;
  savedPriceBRL: number;
  currentPriceBRL: number;
}

const INSIGHT_ICON: Record<PassportInsight["kind"], string> = {
  project_pc: "🖥️",
  resume_search: "⏱️",
  favorites_watch: "📡",
  collection: "🗂️",
  profile: "🎯",
};

function insightAction(i: PassportInsight): { label: string; query: string } | null {
  if (i.kind === "project_pc" && i.suggestedQuery) return { label: `Buscar ${i.suggestedQuery}`, query: i.suggestedQuery };
  if (i.kind === "resume_search") return { label: "Retomar busca", query: i.query };
  if (i.kind === "collection" && i.suggestedQuery) return { label: "Buscar itens", query: i.suggestedQuery };
  return null;
}

export function PassportBriefing({ onUpgrade }: { onUpgrade?: () => void }) {
  const snap = useMemory();
  const isPassport = usePassport();
  const [checks, setChecks] = useState<PriceCheck[] | null>(null);

  useEffect(() => {
    capturePassportActivation();
  }, []);

  const insights = useMemo(() => buildPassportInsights(snap), [snap]);

  // Radar de preço (só assinante): confere os favoritos contra o catálogo
  // atual via /api/products. Melhor esforço — favorito que o repositório não
  // conhece mais é simplesmente pulado (nunca inventamos preço).
  useEffect(() => {
    if (!isPassport) return;
    const favorites = memory.snapshot().favorites.slice(0, 12);
    if (favorites.length === 0) {
      setChecks([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: favorites.map((f) => f.product.id) }),
        });
        if (!res.ok) return;
        const { products } = (await res.json()) as { products: Product[] };
        if (cancelled) return;
        const byId = new Map(products.map((p) => [p.id, p]));
        const verified: PriceCheck[] = [];
        for (const f of favorites) {
          const current = byId.get(f.product.id);
          if (!current || current.offers.length === 0) continue;
          const price = bestPrice(current);
          if (!Number.isFinite(price) || price <= 0) continue;
          verified.push({ id: f.product.id, title: f.product.title, savedPriceBRL: f.lastPriceBRL, currentPriceBRL: price });
        }
        setChecks(verified);
      } catch {
        /* radar é melhor esforço — sem rede, sem drama */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isPassport]);

  if (insights.length === 0) return null; // usuário novo: nada a fingir

  const drops = (checks ?? []).filter((c) => c.currentPriceBRL < c.savedPriceBRL - 0.005);
  const verifiedCount = checks?.length ?? 0;
  const visible = isPassport ? insights : insights.slice(0, 1);
  const locked = isPassport ? [] : insights.slice(1);

  return (
    <section className="surface mb-6 rounded-3xl p-5 animate-rise-in" aria-label="Briefing do Shopping Passport">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold tracking-tight">
          <span className="h-1.5 w-1.5 animate-breathe rounded-full bg-accent" aria-hidden />
          Seu briefing
        </h2>
        <span className="text-[11px] font-semibold text-accent">Fusion Shopping Passport™{isPassport ? " · ativo" : ""}</span>
      </div>

      {/* Radar de preço — só com verificação real */}
      {isPassport && drops.length > 0 && (
        <div className="mb-3 space-y-2">
          {drops.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm">
              <span aria-hidden>📉</span>
              <span className="min-w-0 flex-1 truncate font-medium">{d.title}</span>
              <span className="shrink-0">
                <s className="muted">{brl(d.savedPriceBRL)}</s>{" "}
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{brl(d.currentPriceBRL)}</span>
              </span>
            </div>
          ))}
        </div>
      )}
      {isPassport && checks !== null && verifiedCount > 0 && drops.length === 0 && (
        <p className="mb-3 rounded-2xl bg-accent/5 px-4 py-2.5 text-xs muted">
          📡 Radar de preço: {verifiedCount} favorito(s) verificado(s) agora — nenhum caiu de preço. Você fica sabendo na hora em que cair.
        </p>
      )}

      <div className="space-y-2">
        {visible.map((i) => {
          const action = insightAction(i);
          return (
            <div key={i.kind} className="flex items-start gap-3 rounded-2xl border border-[color:var(--hairline)] px-4 py-3">
              <span className="text-lg" aria-hidden>{INSIGHT_ICON[i.kind]}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{i.title}</div>
                <p className="mt-0.5 text-xs muted">{i.detail}</p>
              </div>
              {action && (
                <a href={`/?q=${encodeURIComponent(action.query)}`} className="btn-ghost shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-accent">
                  {action.label}
                </a>
              )}
            </div>
          );
        })}
      </div>

      {/* Plano gratuito: mostra o que o Passport faria — com os dados REAIS do usuário */}
      {!isPassport && locked.length > 0 && (
        <div className="mt-3 rounded-2xl border border-dashed border-[color:var(--hairline)] px-4 py-3">
          <p className="text-xs muted">
            🔒 O Passport acompanharia mais {locked.length} coisa{locked.length === 1 ? "" : "s"} por você agora:{" "}
            {locked.map((l) => l.title.toLowerCase()).join(" · ")} — além do radar de preço dos seus favoritos.
          </p>
          {onUpgrade && (
            <button onClick={onUpgrade} className="btn-primary mt-2 rounded-xl px-4 py-2 text-xs font-semibold">
              Conhecer o Shopping Passport
            </button>
          )}
        </div>
      )}
    </section>
  );
}
