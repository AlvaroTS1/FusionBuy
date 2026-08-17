"use client";

import { useEffect, useState } from "react";
import { getDeviceId } from "@/lib/device-id";
import { useT } from "@/i18n/context";

/**
 * "Análise Inteligente" — exclusiva do Fusion Buy Passport. Mostra
 * EXATAMENTE os mesmos resultados do plano gratuito; só adiciona esta
 * camada de IA por cima. Nunca bloqueia nem atrasa a busca gratuita — é uma
 * chamada própria, independente, que só assinantes disparam.
 */
export function AiAdvisorPanel({ query }: { query: string }) {
  const dict = useT();
  const [state, setState] = useState<{ status: "loading" | "ready" | "unavailable"; text?: string }>({ status: "loading" });

  useEffect(() => {
    if (!query.trim()) return;
    let cancelled = false;
    setState({ status: "loading" });
    fetch("/api/advisor/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: query, deviceId: getDeviceId() }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.available && json?.analysis?.text) setState({ status: "ready", text: json.analysis.text });
        else setState({ status: "unavailable" });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "unavailable" });
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  if (state.status === "unavailable") return null;

  return (
    <section className="surface mb-5 rounded-2xl p-4 animate-rise-in" aria-live="polite">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent">
        <span aria-hidden>🧠</span> {dict.advisor.aiTitle}
      </div>
      {state.status === "loading" ? (
        <div className="space-y-2" aria-hidden>
          <div className="shimmer h-3 w-full animate-shimmer rounded-full" />
          <div className="shimmer h-3 w-4/5 animate-shimmer rounded-full" />
          <div className="shimmer h-3 w-3/5 animate-shimmer rounded-full" />
        </div>
      ) : (
        <p className="whitespace-pre-line text-sm leading-relaxed">{state.text}</p>
      )}
    </section>
  );
}
