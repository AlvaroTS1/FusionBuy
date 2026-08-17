"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";

export default function LoginPage() {
  const [googleReady, setGoogleReady] = useState(false);

  useEffect(() => {
    fetch("/api/auth/status")
      .then((r) => r.json())
      .then((s) => setGoogleReady(Boolean(s?.enabled && s?.providers?.some((p: { id: string; configured: boolean }) => p.id === "google" && p.configured))))
      .catch(() => setGoogleReady(false));
  }, []);

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <div className="surface overflow-hidden rounded-4xl animate-scale-in">
        <div className="lumin-line h-[2px] w-full" />
        <div className="p-7">
          <h1 className="text-2xl font-bold tracking-tight">Bem-vindo de volta</h1>
          <p className="mt-1 text-sm muted">Entre com sua conta Google para sincronizar seu histórico entre dispositivos.</p>

          <div className="mt-6 grid gap-2">
            {googleReady ? (
              <button
                onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
                className="btn-primary flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold"
              >
                Entrar com Google
              </button>
            ) : (
              // Sem provider configurado: nenhum botão morto — convidado é o caminho.
              <a href="/" className="btn-primary flex items-center justify-center rounded-xl py-3 text-sm font-semibold">
                Continuar como convidado
              </a>
            )}
          </div>

          {googleReady && (
            <p className="mt-5 text-center text-xs muted">
              Não quer entrar agora? <a href="/" className="text-accent">Continuar como convidado</a>
            </p>
          )}
          <p className="mt-3 text-center text-[10px] muted">
            Sem senha, sem cadastro separado — o Fusion Buy nunca guarda senha própria. O login é só para sincronizar
            o que você já pode fazer como convidado.
          </p>
        </div>
      </div>
    </div>
  );
}
