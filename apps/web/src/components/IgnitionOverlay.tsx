"use client";

import { useEffect, useState } from "react";

/**
 * Fusion Living Search Interface V2 — Ignição.
 * O "power-on": no instante em que uma busca começa a partir do repouso, uma
 * varredura de luz atravessa o topo e um brilho frio floresce — mascarando a
 * troca de estado (hero → comando) e sinalizando que o usuário "entrou em outro
 * modo". Camada fixa, aria-hidden, pointer-events:none, que se desmonta sozinha
 * em ~0,8s — zero interferência com layout, foco ou cliques.
 *
 * `trigger` é um contador: cada incremento dispara uma ignição.
 */
export function IgnitionOverlay({ trigger }: { trigger: number }) {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (trigger === 0) return; // 0 = nunca disparou
    setPlaying(true);
    const t = setTimeout(() => setPlaying(false), 800);
    return () => clearTimeout(t);
  }, [trigger]);

  if (!playing) return null;
  return (
    <div className="flsi-ignite" aria-hidden>
      <div className="flsi-ignite-bloom" />
      <div className="flsi-ignite-beam" />
    </div>
  );
}
