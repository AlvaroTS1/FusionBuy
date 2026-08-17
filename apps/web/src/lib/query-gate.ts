"use client";

/**
 * Query Gate (Sprint Vision — Objetivos 4/5/6) · camada de COMPOSIÇÃO
 * Junta o Confidence Engine + o Intent Clarification Engine numa decisão
 * única antes da busca:
 *   - impossible  → produto que não existe (RTX Samsung) → humor, não pesquisa
 *   - clarify     → ambíguo (SSD, Nike, Mouse) → pergunta
 *   - search      → claro (SSD Samsung 990 Pro, RTX 5070 Ti) → pesquisa direto
 *
 * É um lib (não um engine): pode compor vários engines. Nenhum engine importa
 * outro por causa disto.
 */
import { assessConfidence } from "@/engines/confidence";
import { BRAND_MAKES, type BroadCategory } from "@/engines/product-knowledge/lexicon";
import { clarify, type ClarificationQuestion, type MemoryHint } from "@/engines/intent-clarification";

export type QueryGateResult =
  | { action: "search" }
  | { action: "impossible"; message: string }
  | { action: "clarify"; question: ClarificationQuestion };

/** Rótulo + enriquecimento para oferecer categorias de uma marca (ex.: Nike → Tênis/Roupa). */
const CATEGORY_OPTION: Partial<Record<BroadCategory, { label: string; enrich: string }>> = {
  calcados: { label: "Tênis / Calçados", enrich: "tenis" },
  roupa: { label: "Roupa", enrich: "camiseta" },
  celular: { label: "Celular", enrich: "celular" },
  tv: { label: "TV", enrich: "tv" },
  notebook: { label: "Notebook", enrich: "notebook" },
  hardware: { label: "Hardware / componente", enrich: "hardware" },
  eletrodomestico: { label: "Eletrodoméstico", enrich: "eletrodomestico" },
  relogio: { label: "Relógio / Smartwatch", enrich: "smartwatch" },
  audio: { label: "Áudio / Fone", enrich: "fone" },
  perfume: { label: "Perfume", enrich: "perfume" },
  monitor: { label: "Monitor", enrich: "monitor" },
  drone: { label: "Drone", enrich: "drone" },
  camera: { label: "Câmera", enrich: "camera" },
};

function brandCategoryQuestion(text: string, brand: string): ClarificationQuestion {
  const makes = BRAND_MAKES[brand];
  const options = makes
    ? [...makes].map((c) => CATEGORY_OPTION[c]).filter((o): o is { label: string; enrich: string } => Boolean(o)).map((o) => ({ label: o.label, enrich: `${brand} ${o.enrich}` }))
    : [];
  const brandName = brand.charAt(0).toUpperCase() + brand.slice(1);
  return {
    categoryKey: `brand:${brand}`,
    prompt: `🔎 ${brandName} faz muita coisa boa. Qual produto você procura?`,
    options,
  };
}

export function gateQuery(text: string, memoryHint?: MemoryHint | null): QueryGateResult {
  const assessment = assessConfidence(text);

  // Objetivo 6 — produto impossível: nunca pesquisa, responde com humor.
  if (assessment.level === "impossible" && assessment.knowledge.impossible) {
    return { action: "impossible", message: assessment.knowledge.impossible.funny };
  }

  // Objetivo 5 — pergunta específica de categoria conhecida (SSD, Notebook, Mouse...).
  const clarification = clarify(text, memoryHint);
  if (clarification.needsClarification && clarification.question) {
    return { action: "clarify", question: clarification.question };
  }

  // Claro o suficiente (SSD Samsung 990 Pro, RTX 5070 Ti, Notebook Dell i7) → pesquisa.
  if (assessment.level === "clear") {
    return { action: "search" };
  }

  // Ambíguo mas sem regra de categoria (ex.: marca sozinha "Nike"): pergunta o tipo.
  if (assessment.knowledge.brand && !assessment.knowledge.category) {
    return { action: "clarify", question: brandCategoryQuestion(text, assessment.knowledge.brand) };
  }

  // Nada reconhecido: deixa passar (a busca honesta pode não achar nada, mas
  // não travamos o usuário — ele pode ter digitado algo válido fora do léxico).
  return { action: "search" };
}
