"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { brl } from "@/lib/format";
import { memory, useMemory, track } from "@/lib/memory-client";
import { useIdentity, signOut } from "@/lib/identity";
import { MemoryEngine } from "@/engines/memory/memory-engine";
import { PassportBriefing } from "@/components/PassportBriefing";

const PassportModal = dynamic(() => import("@/components/PassportModal").then((m) => m.PassportModal), { ssr: false });

const SOURCE_ICON: Record<string, string> = { text: "⌨️", image: "🖼️", camera: "◎" };

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="rounded-2xl border border-[color:var(--hairline)] px-3 py-3 text-center backdrop-blur">
      <div className="text-2xl font-bold tracking-tight">{value}</div>
      <div className="text-[11px] muted">{label}</div>
    </div>
  );
}

export default function DashboardPage() {
  const snap = useMemory();
  const identity = useIdentity();
  const [colName, setColName] = useState("");
  const [showPassport, setShowPassport] = useState(false);
  // Deriva stats/preferências do MESMO snapshot reativo do hook (e não de uma
  // leitura direta do localStorage): na hidratação o servidor e o cliente veem
  // o mesmo snapshot vazio, e o real entra logo em seguida — sem mismatch.
  const { stats, top } = useMemo(() => {
    const view = new MemoryEngine({ load: () => snap, save: () => {} });
    return { stats: view.stats(), top: view.topPreferences() };
  }, [snap]);

  const createCollection = () => {
    const name = colName.trim();
    if (!name) return;
    memory.collections.create(name);
    track({ type: "CollectionCreated", name });
    setColName("");
  };

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 pb-24">
      <header className="flex items-center justify-between py-5">
        <a href="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-xl bg-gradient-to-br from-accent to-[color:var(--accent-2)] text-white shadow-[0_6px_18px_-6px_var(--glow)]">
            <span className="text-xs">◆</span>
          </span>
          Meu <span className="text-accent">Painel</span>
        </a>
        <div className="flex items-center gap-2 text-sm">
          {identity.kind === "authenticated" ? (
            <>
              <span className="muted">Olá, {identity.name.split(" ")[0]}</span>
              <button onClick={() => signOut()} className="btn-ghost rounded-xl px-3 py-2">Sair</button>
            </>
          ) : (
            <a href="/login" className="btn-primary rounded-xl px-3 py-2 font-semibold">Entrar com Google</a>
          )}
          <a href="/" className="btn-ghost rounded-xl px-3 py-2">Buscar</a>
        </div>
      </header>

      {identity.kind === "guest" && (
        <div className="surface mb-6 flex items-center justify-between gap-3 rounded-2xl p-4 animate-rise-in">
          <p className="text-sm">Você está no modo convidado. <span className="muted">Entre com sua conta Google para sincronizar entre dispositivos.</span></p>
          <a href="/login" className="btn-primary shrink-0 rounded-xl px-4 py-2 text-sm font-semibold">Entrar com Google</a>
        </div>
      )}

      {/* Fusion Shopping Passport™ — briefing vivo, montado só com os motores */}
      <PassportBriefing onUpgrade={() => setShowPassport(true)} />

      {/* Estatísticas */}
      <div className="mb-6 grid grid-cols-3 gap-3 sm:grid-cols-5 animate-rise-in">
        <Stat value={stats.searches} label="pesquisas" />
        <Stat value={stats.favorites} label="favoritos" />
        <Stat value={stats.collections} label="coleções" />
        <Stat value={stats.viewed} label="vistos" />
        <Stat value={stats.comparisons} label="comparações" />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Histórico */}
        <section className="surface rounded-3xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold tracking-tight">Histórico</h2>
            {snap.history.length > 0 && (
              <button onClick={() => memory.history.clear()} className="text-xs text-rose-500">Limpar</button>
            )}
          </div>
          {snap.history.length === 0 ? (
            <p className="py-6 text-center text-sm muted">Suas pesquisas aparecerão aqui.</p>
          ) : (
            <ul className="space-y-2">
              {snap.history.slice(0, 12).map((h) => (
                <li key={h.id} className="flex items-center gap-2 rounded-xl border border-[color:var(--hairline)] px-3 py-2 text-sm">
                  <span aria-hidden>{SOURCE_ICON[h.source] ?? "⌨️"}</span>
                  <a href={`/?q=${encodeURIComponent(h.query)}`} className="min-w-0 flex-1 truncate hover:text-accent">{h.query}</a>
                  <span className="shrink-0 text-[11px] muted">{h.resultCount} result.</span>
                  <button onClick={() => memory.history.remove(h.id)} className="shrink-0 text-xs text-rose-400" aria-label="Excluir">✕</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Preferências aprendidas */}
        <section className="surface rounded-3xl p-5">
          <h2 className="mb-3 font-bold tracking-tight">Preferências aprendidas</h2>
          <div className="space-y-2 text-sm">
            <Pref label="Marcas" items={top.brands} />
            <Pref label="Categorias" items={top.categories} />
            <Pref label="Lojas" items={top.stores} />
            {top.avgPrice != null && (
              <div className="flex justify-between">
                <span className="muted">Faixa de preço</span>
                <span>{brl(top.priceRange.min ?? 0)} – {brl(top.priceRange.max ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="muted">Frete grátis</span>
              <span>{top.prefersFreeShipping ? "prefere ✓" : "—"}</span>
            </div>
          </div>
          <p className="mt-3 text-[11px] muted">Pronto para alimentar o Decision Engine no futuro.</p>
        </section>

        {/* Favoritos */}
        <section className="surface rounded-3xl p-5 md:col-span-2">
          <h2 className="mb-3 font-bold tracking-tight">Favoritos</h2>
          {snap.favorites.length === 0 ? (
            <p className="py-6 text-center text-sm muted">Toque no 🤍 de um produto para salvá-lo aqui.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {snap.favorites.map((f) => (
                <div key={f.product.id} className="rounded-2xl border border-[color:var(--hairline)] p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.lastImage} alt={f.product.title} className="h-24 w-full rounded-xl object-cover shadow-[0_12px_20px_-10px_rgba(0,0,0,0.5)]" loading="lazy" />
                  <p className="mt-2 line-clamp-2 text-xs font-medium">{f.product.title}</p>
                  <p className="text-sm font-bold">{brl(f.lastPriceBRL)}</p>
                  <p className="text-[11px] muted">{f.lastStore ?? "—"}</p>
                  <button onClick={() => memory.unfavorite(f.product.id)} className="mt-1 text-[11px] text-rose-400">remover</button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Coleções */}
        <section className="surface rounded-3xl p-5 md:col-span-2">
          <h2 className="mb-3 font-bold tracking-tight">Minhas listas</h2>
          <div className="mb-4 flex gap-2">
            <input
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && createCollection()}
              placeholder="Nova lista (ex.: Viagem, Academia)…"
              className="glass flex-1 rounded-xl px-3 py-2 text-sm outline-none"
            />
            <button onClick={createCollection} className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold">Criar</button>
          </div>
          {snap.collections.length === 0 ? (
            <p className="py-4 text-center text-sm muted">Crie listas para organizar suas compras.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {snap.collections.map((c) => (
                <div key={c.id} className="rounded-2xl border border-[color:var(--hairline)] p-4">
                  <div className="text-2xl">{c.icon}</div>
                  <p className="mt-1 font-semibold">{c.name}</p>
                  <p className="text-[11px] muted">{c.productIds.length} produto(s)</p>
                  <button onClick={() => memory.collections.remove(c.id)} className="mt-2 text-[11px] text-rose-400">excluir</button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {showPassport && <PassportModal onClose={() => setShowPassport(false)} />}
    </div>
  );
}

function Pref({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="muted">{label}</span>
      <div className="flex flex-wrap justify-end gap-1">
        {items.length === 0 ? <span className="muted">—</span> : items.map((i) => (
          <span key={i} className="chip rounded-full px-2 py-0.5 text-[11px]">{i}</span>
        ))}
      </div>
    </div>
  );
}
