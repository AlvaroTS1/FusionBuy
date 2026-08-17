"use client";

/**
 * Release Candidate 1.0 (Objetivo 5) — instalação inteligente do PWA.
 * Nunca aparece na primeira visita: só depois de algumas pesquisas reais
 * (reaproveita memory.stats().searches — dado real já rastreado, não um
 * contador novo inventado). Mensagem amigável, nunca o prompt cru do
 * navegador de cara. Registra o service worker (public/sw.js) — sem ele o
 * Chrome nunca considera o app instalável.
 */
import { useEffect, useState } from "react";
import { memory } from "@/lib/memory-client";

const DISMISS_KEY = "fusion.pwa-install-dismissed.v1";
const MIN_INTERACTIONS = 2;

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* PWA não fica instalável, mas o app continua funcionando normalmente */
      });
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setVisible(false);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!deferred) return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      /* ignore */
    }
    if (!dismissed && memory.stats().searches >= MIN_INTERACTIONS) setVisible(true);
  }, [deferred]);

  if (!visible || !deferred) return null;

  const install = async () => {
    setVisible(false);
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* usuário fechou o prompt nativo — sem problema */
    }
    setDeferred(null);
  };

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="fixed bottom-4 left-1/2 z-40 w-[92%] max-w-md -translate-x-1/2">
      <div className="surface animate-rise-in rounded-2xl p-4 shadow-[0_24px_48px_-20px_rgba(0,0,0,0.5)]">
        <div className="flex items-start gap-3">
          <span className="text-2xl" aria-hidden>📲</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Instale o Fusion Buy e tenha acesso mais rápido às suas pesquisas.</p>
            <div className="mt-3 flex gap-2">
              <button onClick={install} className="btn-primary rounded-xl px-4 py-1.5 text-xs font-semibold">Instalar</button>
              <button onClick={dismiss} className="btn-ghost rounded-xl px-4 py-1.5 text-xs">Agora não</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
