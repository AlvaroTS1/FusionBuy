"use client";

import { useEffect, useState } from "react";

/**
 * Detecta, de forma barata e sem WebGL, se o aparelho é "fraco" — para que a
 * Living Search Interface reduza custo gráfico (blur/vidro/sombra) SEM mudar o
 * comportamento. Começa sempre em "full" (idêntico no servidor e no primeiro
 * render do cliente → zero hydration mismatch) e só rebaixa para "lite" depois
 * de montar. Trocar de tier muda apenas pintura (uma classe), nunca layout.
 */
export function useDeviceTier(): "full" | "lite" {
  const [tier, setTier] = useState<"full" | "lite">("full");

  useEffect(() => {
    try {
      const nav = navigator as Navigator & { deviceMemory?: number };
      const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 8;
      const memory = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 8;
      const smallCoarse =
        window.matchMedia("(pointer: coarse)").matches && window.innerWidth <= 480;
      if (cores <= 4 || memory <= 4 || smallCoarse) setTier("lite");
    } catch {
      /* qualquer falha na detecção mantém a experiência completa */
    }
  }, []);

  return tier;
}
