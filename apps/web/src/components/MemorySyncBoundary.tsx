"use client";

/**
 * Release Candidate 1.0 (Objetivos 3/4/10) — dispara a sincronização da
 * memória assim que detecta uma sessão autenticada. Não renderiza nada;
 * puramente um efeito colateral, montado uma vez no layout raiz.
 */
import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { hydrateFromServer } from "@/lib/memory-client";

export function MemorySyncBoundary() {
  const { status } = useSession();
  const hydrated = useRef(false);

  useEffect(() => {
    if (status === "authenticated" && !hydrated.current) {
      hydrated.current = true;
      void hydrateFromServer();
    }
    if (status === "unauthenticated") {
      hydrated.current = false;
    }
  }, [status]);

  return null;
}
