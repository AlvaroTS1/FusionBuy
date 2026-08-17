"use client";

import type { ReactNode, RefObject } from "react";
import { useDeviceTier } from "@/lib/use-device-tier";

/**
 * Fusion Living Search Interface V2 — Command Deck.
 * A barra de busca compacta renascida como superfície de comando: um núcleo
 * vivo (a entidade), o campo real, e um meridiano de luz FUNCIONAL que varre
 * enquanto a busca realmente carrega (ligado ao `loading` de verdade) e repousa
 * como uma costura de luz quando pronto.
 *
 * Camada 100% visual — não cria input novo, não toca a lógica de busca. O
 * núcleo e o meridiano são aria-hidden/pointer-events:none: leitores de tela e
 * cliques passam direto para o campo real dentro de `children`.
 */
export function CommandDeck({
  children,
  loading,
  className = "",
  innerRef,
}: {
  children: ReactNode;
  loading: boolean;
  className?: string;
  /** Usado só para MEDIR o destino do morph da barra (FLIP). */
  innerRef?: RefObject<HTMLDivElement>;
}) {
  const tier = useDeviceTier();
  return (
    <div
      ref={innerRef}
      className={`flsi-deck ${tier === "lite" ? "flsi-lite" : ""} ${className}`.trim()}
      data-loading={loading ? "true" : "false"}
    >
      <span className="flsi-core" aria-hidden />
      <div className="flsi-body">{children}</div>
      <span className="flsi-meridian" aria-hidden />
    </div>
  );
}
