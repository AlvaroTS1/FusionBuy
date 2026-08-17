"use client";

import type { CSSProperties } from "react";

export interface MorphRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MorphPair {
  from: MorphRect;
  to: MorphRect;
}

/**
 * Fusion Living Search Interface V2 — Morph da barra.
 * O momento decisivo da experiência: a barra que o usuário acabou de usar sai
 * do centro da tela e vira o centro de comando no topo. É um fantasma de vidro
 * (fixo, aria-hidden, pointer-events:none) que percorre o delta MEDIDO entre os
 * dois retângulos — técnica FLIP, animando só transform/opacity.
 *
 * Não substitui nem duplica nenhum campo real: é puramente visual e some em
 * ~0,6s. Se a medição vier inválida, não renderiza nada (degrada limpo).
 */
export function SearchBarMorph({ morph }: { morph: MorphPair | null }) {
  if (!morph) return null;
  const { from, to } = morph;
  if (!(from.width > 0 && from.height > 0 && to.width > 0 && to.height > 0)) return null;

  const style: CSSProperties = {
    left: from.left,
    top: from.top,
    width: from.width,
    height: from.height,
    // Deltas do FLIP consumidos pelo keyframe `flsi-morph-travel`.
    ["--dx" as string]: `${to.left - from.left}px`,
    ["--dy" as string]: `${to.top - from.top}px`,
    ["--sx" as string]: `${to.width / from.width}`,
    ["--sy" as string]: `${to.height / from.height}`,
  };

  return <div className="flsi-morph" style={style} aria-hidden />;
}
