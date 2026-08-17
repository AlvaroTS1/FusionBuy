"use client";

import { useEffect, useState } from "react";
import { useIdentity, signOut } from "@/lib/identity";
import { memory } from "@/lib/memory-client";

function Row({ label, value, action }: { label: string; value?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[color:var(--hairline)] py-3 last:border-0">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-2 text-sm muted">
        {value && <span>{value}</span>}
        {action}
      </div>
    </div>
  );
}

export default function AccountPage() {
  const identity = useIdentity();
  const [alertCount, setAlertCount] = useState<number | null>(null);

  useEffect(() => {
    if (identity.kind !== "authenticated") return;
    fetch("/api/alerts")
      .then((r) => r.json())
      .then((d) => setAlertCount(Array.isArray(d?.alerts) ? d.alerts.length : 0))
      .catch(() => setAlertCount(null));
  }, [identity.kind]);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(memory.snapshot(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fusion-buy-meus-dados.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteAccount = () => {
    if (!confirm("Excluir a conta e todos os dados locais? Esta ação não pode ser desfeita.")) return;
    try {
      localStorage.removeItem("fusion.memory.v1");
      localStorage.removeItem("fusion.favorites.v1");
      localStorage.removeItem("fusion.device-id.v1");
    } catch {
      /* ignore */
    }
    signOut();
    window.location.href = "/";
  };

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 pb-24">
      <header className="flex items-center justify-between py-5">
        <a href="/dashboard" className="text-lg font-extrabold tracking-tight">← Configurações</a>
        <a href="/" className="btn-ghost rounded-xl px-3 py-2 text-sm">Buscar</a>
      </header>

      {/* Perfil */}
      <section className="surface mb-6 rounded-3xl p-5">
        <h2 className="mb-2 font-bold tracking-tight">Perfil</h2>
        {identity.kind === "authenticated" ? (
          <>
            <Row label="Nome" value={identity.name} />
            <Row label="E-mail" value={identity.email} />
            <Row label="Sessão" action={<button onClick={() => signOut()} className="btn-ghost rounded-lg px-3 py-1.5">Sair</button>} />
          </>
        ) : (
          <div className="flex items-center justify-between">
            <p className="text-sm muted">Você está no modo convidado.</p>
            <a href="/login" className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold">Entrar com Google</a>
          </div>
        )}
      </section>

      {/* Configurações */}
      <section className="surface mb-6 rounded-3xl p-5">
        <h2 className="mb-2 font-bold tracking-tight">Preferências</h2>
        <Row label="Tema" value="Sistema (claro/escuro automático)" />
        <Row label="Idioma" value="Português (BR)" />
        <Row label="Moeda" value="BRL (R$)" />
        <Row
          label="Alertas de preço"
          value={
            identity.kind === "authenticated"
              ? alertCount == null
                ? "carregando…"
                : `${alertCount} produto(s) acompanhado(s)`
              : "entre com Google para ativar"
          }
        />
        <Row
          label="Privacidade"
          value={identity.kind === "authenticated" ? "Sincronizado com sua conta" : "Dados ficam só no seu dispositivo"}
        />
      </section>

      {/* Dados */}
      <section className="surface rounded-3xl p-5">
        <h2 className="mb-2 font-bold tracking-tight">Seus dados</h2>
        <Row label="Exportar dados" action={<button onClick={exportData} className="btn-ghost rounded-lg px-3 py-1.5">Baixar JSON</button>} />
        <Row label="Excluir conta e dados" action={<button onClick={deleteAccount} className="rounded-lg bg-rose-500/10 px-3 py-1.5 text-rose-500">Excluir</button>} />
      </section>
    </div>
  );
}
