"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/context";

// Skeleton holográfico — o resultado "materializa" no lugar certo.
function SkeletonCard({ i }: { i: number }) {
  return (
    <div className="surface overflow-hidden rounded-3xl animate-rise-in" style={{ animationDelay: `${i * 70}ms` }}>
      <div className="shimmer h-44 w-full animate-shimmer" />
      <div className="space-y-3 p-4">
        <div className="shimmer h-3 w-3/4 animate-shimmer rounded-full" />
        <div className="shimmer h-3 w-1/2 animate-shimmer rounded-full" />
        <div className="shimmer h-6 w-1/3 animate-shimmer rounded-full" />
      </div>
    </div>
  );
}

export function SearchLoader() {
  const dict = useT();
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % dict.loading.steps.length), 1100);
    return () => clearInterval(id);
  }, [dict.loading.steps.length]);

  return (
    <div className="animate-fade-in">
      {/* Anúncio único pra leitor de tela — não repete a cada troca de etapa (evitaria spam). */}
      <p className="sr-only" role="status" aria-live="polite">
        {dict.loading.announcement}
      </p>
      <div aria-hidden className="mx-auto mb-6 flex w-fit items-center gap-3 rounded-full hairline px-4 py-2 text-sm backdrop-blur">
        <span className="relative grid h-4 w-4 place-items-center">
          <span className="absolute h-4 w-4 animate-breathe rounded-full bg-accent/50 blur-[3px]" />
          <span className="h-2 w-2 rounded-full bg-accent" />
        </span>
        <span key={step} className="animate-fade-up font-medium">
          {dict.loading.steps[step]}
          <span className="ml-0.5 animate-pulse">…</span>
        </span>
      </div>
      <div aria-hidden className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} i={i} />
        ))}
      </div>
    </div>
  );
}
