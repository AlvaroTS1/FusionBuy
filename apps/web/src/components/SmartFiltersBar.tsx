"use client";

/**
 * Shopping Intelligence Engine™ · Filtros humanos (Objetivo 2) — apresentação.
 * Painel OPCIONAL (o usuário abre se quiser) em vez de perguntas obrigatórias
 * antes de toda busca — decisão de UX desta Sprint: um formulário de 4
 * perguntas forçado a cada busca atrapalharia mais do que ajudaria (viola o
 * princípio "isso ajuda o usuário a comprar melhor?"). Nenhuma lógica de
 * negócio aqui, só monta o texto via applySmartFilters (motor).
 */
import { useState } from "react";
import { SMART_FILTERS, applySmartFilters } from "@/engines/shopping-intelligence";

interface Props {
  onApply: (enrichedText: string) => void;
  baseText: string;
  preferredBrandLabel?: string | null;
}

export function SmartFiltersBar({ onApply, baseText, preferredBrandLabel }: Props) {
  const [open, setOpen] = useState(false);
  // Guarda o LABEL escolhido por categoria (não o enrich — várias opções
  // podem ter enrich vazio, ex.: "Sem limite"/"Tanto faz", e comparar por
  // enrich confundiria qual delas está selecionada).
  const [chosenLabel, setChosenLabel] = useState<Record<string, string>>({});

  const pick = (key: string, label: string) => {
    setChosenLabel((prev) => ({ ...prev, [key]: prev[key] === label ? "" : label }));
  };

  const apply = () => {
    const enrichments = SMART_FILTERS.map((f) => {
      const label = chosenLabel[f.key];
      return f.options.find((o) => o.label === label)?.enrich ?? "";
    });
    onApply(applySmartFilters(baseText, enrichments));
    setOpen(false);
  };

  return (
    <div className="mb-4">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="smart-filters-panel" className="btn-ghost min-h-[44px] rounded-xl px-3 py-1.5 text-xs font-medium">
        🎛️ Refinar busca {open ? "▲" : "▼"}
      </button>
      {open && (
        <div id="smart-filters-panel" className="surface mt-2 rounded-2xl p-4 animate-fade-in">
          {SMART_FILTERS.map((f) => (
            <div key={f.key} className="mb-3 last:mb-0" role="group" aria-label={f.prompt}>
              <p className="mb-1.5 text-xs font-semibold muted">
                {f.prompt}
                {f.key === "brand" && preferredBrandLabel && (
                  <span className="ml-1.5 font-normal text-accent">💡 você costuma preferir {preferredBrandLabel}</span>
                )}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {f.options.map((o) => (
                  <button
                    key={o.label}
                    onClick={() => pick(f.key, o.label)}
                    aria-pressed={chosenLabel[f.key] === o.label}
                    className={`chip min-h-[36px] rounded-full px-3 py-1 text-xs ${chosenLabel[f.key] === o.label ? "bg-accent text-white" : ""}`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button onClick={apply} className="btn-primary mt-2 min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold">
            Aplicar filtros
          </button>
        </div>
      )}
    </div>
  );
}
