"use client";

/**
 * Fusion Intent Clarification Engine™ · Apresentação (client-only)
 * Só renderiza o que o motor decidiu — nenhuma lógica de negócio aqui.
 * Reaproveita as classes visuais já existentes (surface/chip/btn-*) para não
 * parecer um formulário estranho ao resto do site.
 */
import type { ClarificationQuestion } from "@/engines/intent-clarification";

interface Props {
  question: ClarificationQuestion;
  originalText: string;
  onPick: (enrich: string) => void;
  onSearchAnyway: () => void;
}

export function ClarificationCard({ question, originalText, onPick, onSearchAnyway }: Props) {
  return (
    <section className="surface mb-6 rounded-3xl p-5 animate-rise-in sm:p-6">
      <p className="whitespace-pre-line text-lg font-semibold leading-snug">{question.prompt}</p>

      {question.memoryNote && (
        <p className="mt-2 rounded-xl bg-accent/10 px-3 py-2 text-sm text-accent">💡 {question.memoryNote}</p>
      )}

      {question.options.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {question.options.map((opt) => (
            <button
              key={opt.label}
              onClick={() => onPick(opt.enrich)}
              className="chip rounded-full px-4 py-2 text-sm font-medium transition-transform hover:scale-[1.03]"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      <button onClick={onSearchAnyway} className="mt-4 text-xs muted hover:underline">
        Buscar &ldquo;{originalText}&rdquo; mesmo assim →
      </button>
    </section>
  );
}
