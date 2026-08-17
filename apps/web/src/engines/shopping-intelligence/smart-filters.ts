/**
 * Shopping Intelligence Engine™ · Filtros humanos (Objetivo 2)
 * Perguntas de linguagem natural em vez de dezenas de checkboxes técnicos.
 * Cada resposta vira um fragmento que enriquece a consulta (mesma convenção
 * do Intent Clarification Engine: enrich concatena texto, nunca dispara
 * lógica própria — quem interpreta continua sendo o Query Engine, intacto).
 */
import { hasWord } from "@/engines/query/text-match";
import type { SmartFilterQuestion } from "./types";

export const SMART_FILTERS: readonly SmartFilterQuestion[] = [
  {
    key: "budget",
    prompt: "Quanto pretende gastar?",
    options: [
      { label: "Até R$ 500", enrich: "ate 500 reais" },
      { label: "Até R$ 1.000", enrich: "ate 1000 reais" },
      { label: "Até R$ 2.000", enrich: "ate 2000 reais" },
      { label: "Sem limite", enrich: "" },
    ],
  },
  {
    key: "delivery",
    prompt: "Precisa chegar rápido?",
    options: [
      { label: "Sim, o quanto antes", enrich: "entrega rapida" },
      { label: "Posso esperar", enrich: "" },
    ],
  },
  {
    key: "condition",
    prompt: "Novo ou usado?",
    options: [
      { label: "Novo", enrich: "novo" },
      { label: "Usado", enrich: "usado" },
      { label: "Tanto faz", enrich: "" },
    ],
  },
  {
    key: "brand",
    prompt: "Marca favorita?",
    options: [
      { label: "Não tenho", enrich: "" },
      { label: "Intel", enrich: "intel" },
      { label: "AMD", enrich: "amd" },
      { label: "Apple", enrich: "apple" },
      { label: "Samsung", enrich: "samsung" },
      { label: "Dell", enrich: "dell" },
      { label: "Lenovo", enrich: "lenovo" },
    ],
  },
];

/** Junta as respostas escolhidas ao texto original — nunca substitui, só acrescenta. */
export function applySmartFilters(baseText: string, chosenEnrichments: string[]): string {
  const extra = chosenEnrichments.filter(Boolean).join(" ");
  return extra ? `${baseText} ${extra}`.trim() : baseText;
}

/**
 * Pré-seleciona a opção de marca favorita a partir do Memory Engine
 * (Objetivo 8) — só quando há histórico REAL; nunca fabrica uma preferência.
 */
export function preferredBrandOption(topBrands: string[]): string | null {
  if (topBrands.length === 0) return null;
  const brandRule = SMART_FILTERS.find((f) => f.key === "brand");
  const top = topBrands[0].toLowerCase();
  const match = brandRule?.options.find((o) => o.enrich && hasWord(top, o.enrich));
  return match?.label ?? null;
}
