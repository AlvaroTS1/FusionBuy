"use client";

/**
 * Release Candidate 1.0 (Objetivo 2) — sugestão contextual de login, NUNCA
 * bloqueante. Só aparece para convidados, depois de algum uso real
 * (memory.stats().searches — mesmo dado real do Objetivo 5), e só se ainda
 * não foi dispensada.
 */
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { memory } from "@/lib/memory-client";

const DISMISS_KEY = "fusion.save-history-dismissed.v1";
const MIN_INTERACTIONS = 3;

export function SaveHistoryPrompt() {
  const { status } = useSession();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (status !== "unauthenticated") {
      setVisible(false);
      return;
    }
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      /* ignore */
    }
    setVisible(!dismissed && memory.stats().searches >= MIN_INTERACTIONS);
  }, [status]);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="surface mb-5 flex items-center justify-between gap-3 rounded-2xl p-3.5 text-sm animate-rise-in">
      <span>Quer salvar seu histórico e receber alertas de preço? <span className="muted">Entre com sua conta Google.</span></span>
      <div className="flex shrink-0 gap-2">
        <a href="/login" className="btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold">Entrar</a>
        <button onClick={dismiss} className="btn-ghost rounded-lg px-3 py-1.5 text-xs">Agora não</button>
      </div>
    </div>
  );
}
