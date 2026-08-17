"use client";

/**
 * Release Candidate 1.0 (Objetivo 6) — onboarding mínimo, primeira execução
 * apenas. 4 linhas, sem tutorial longo, fechável a qualquer momento.
 */
import { useEffect, useState } from "react";

const SEEN_KEY = "fusion.onboarding-seen.v1";

const STEPS = [
  { icon: "🔍", text: "Encontre produtos descrevendo ou fotografando o que procura" },
  { icon: "⚖️", text: "Compare preços entre lojas automaticamente" },
  { icon: "🏆", text: "Descubra o melhor custo-benefício, com explicação real" },
  { icon: "📈", text: "Acompanhe preços dos produtos que favoritar" },
];

export function Onboarding() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(SEEN_KEY)) setShow(true);
    } catch {
      /* ignore */
    }
  }, []);

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 animate-fade-in" onClick={dismiss}>
      <div className="surface w-full max-w-sm rounded-3xl p-6 animate-scale-in" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold tracking-tight">Bem-vindo ao Fusion Buy</h2>
        <ul className="mt-4 space-y-3">
          {STEPS.map((s) => (
            <li key={s.text} className="flex items-start gap-2.5 text-sm">
              <span aria-hidden>{s.icon}</span>
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
        <button onClick={dismiss} className="btn-primary mt-5 w-full rounded-xl py-2.5 text-sm font-semibold">
          Entendi, vamos lá
        </button>
      </div>
    </div>
  );
}
