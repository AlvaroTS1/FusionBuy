"use client";

import type { DiscoveryPanel as DiscoveryPanelData, RefinementOption } from "@/engines/fske";
import { PRICE_BUCKETS, type PriceBucket } from "@/lib/discovery-state";
import { useT } from "@/i18n/context";

/**
 * Discovery Panel V2 — refinador de busca REAL, não decorativo.
 * Puramente apresentacional: recebe o estado (trilha + faixa de preço) e o
 * próximo nível de opções que o FSKE já decidiu, e só CHAMA os handlers —
 * nenhuma regra de domínio, nenhuma composição de texto de busca vive aqui.
 * Cada clique é refletido imediatamente (selected/not-selected de verdade,
 * nunca só hover) porque o estado vem de fora e é a fonte única de verdade.
 */
export function DiscoveryPanel({
  panel,
  trail,
  priceBucket,
  onPickOption,
  onSelectPrice,
  onRemoveTrail,
  onClear,
}: {
  /** Próximo nível de opções (o que o FSKE decidiu pra ESTA busca) — ou null se já específico o bastante. */
  panel: DiscoveryPanelData | null;
  /** Trilha de refinamentos já escolhidos nesta sessão (marca -> família -> linha). */
  trail: RefinementOption[];
  priceBucket: PriceBucket | null;
  onPickOption: (option: RefinementOption) => void;
  onSelectPrice: (bucket: PriceBucket) => void;
  onRemoveTrail: (index: number) => void;
  onClear: () => void;
}) {
  const dict = useT();
  const hasActiveFilters = trail.length > 0 || priceBucket !== null;

  const title = panel
    ? panel.kind === "family-line"
      ? dict.discovery.familyLinePrompt(panel.subject)
      : panel.kind === "category-brand"
        ? dict.discovery.categoryBrandPrompt(panel.subject)
        : dict.discovery.brandPrompt(panel.subject)
    : null;

  return (
    <section className="mb-5 animate-rise-in space-y-3" aria-label="Discovery">
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold muted">{dict.discovery.activeFiltersLabel}:</span>
          {trail.map((option, i) => (
            <button
              key={option.query}
              onClick={() => onRemoveTrail(i)}
              className="chip flex items-center gap-1.5 rounded-full border-accent/40 bg-accent/10 px-3 py-1 font-medium text-accent"
              aria-label={dict.discovery.removeFilter(option.label)}
            >
              {option.icon && <span aria-hidden>{option.icon}</span>}
              {option.label}
              <span aria-hidden>×</span>
            </button>
          ))}
          {priceBucket && (
            <button
              onClick={() => onSelectPrice(priceBucket)}
              className="chip flex items-center gap-1.5 rounded-full border-accent/40 bg-accent/10 px-3 py-1 font-medium text-accent"
              aria-label={dict.discovery.removeFilter(priceBucket.label)}
            >
              {priceBucket.label}
              <span aria-hidden>×</span>
            </button>
          )}
          <button onClick={onClear} className="ml-1 text-xs font-semibold text-rose-500 hover:underline">
            {dict.discovery.clearFilters}
          </button>
        </div>
      )}

      {panel && (
        <div>
          <p className="mb-2 text-xs font-semibold muted">{title}</p>
          <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
            {panel.options.map((option) => (
              <button
                key={option.query}
                onClick={() => onPickOption(option)}
                aria-pressed={false}
                className="chip shrink-0 snap-start whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium"
              >
                {option.icon && (
                  <span className="mr-1.5" aria-hidden>
                    {option.icon}
                  </span>
                )}
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div role="radiogroup" aria-label={dict.discovery.priceLabel}>
        <p className="mb-2 text-xs font-semibold muted">{dict.discovery.priceLabel}</p>
        <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
          {PRICE_BUCKETS.map((bucket) => {
            const selected = priceBucket?.id === bucket.id;
            return (
              <button
                key={bucket.id}
                role="radio"
                aria-checked={selected}
                onClick={() => onSelectPrice(bucket)}
                className={`chip shrink-0 snap-start whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  selected ? "border-accent bg-accent text-white" : ""
                }`}
              >
                {selected && (
                  <span className="mr-1" aria-hidden>
                    ✓
                  </span>
                )}
                {bucket.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
