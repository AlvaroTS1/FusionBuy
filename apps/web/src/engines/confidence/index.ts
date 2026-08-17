/**
 * Confidence Engine (Sprint Vision — Objetivo 4)
 * Motor NOVO, totalmente desacoplado, responsabilidade única: dado um texto
 * (digitado OU derivado de uma foto), diz o quão CONFIANTE o sistema está de
 * que entendeu o pedido — e o que falta. 100% determinístico, zero IA.
 *
 * Não pesquisa, não pergunta, não decide nada além da confiança. Quem usa
 * (clarification / discovery) decide o que fazer com o veredito.
 */
import { extractKnowledge, type ProductKnowledge } from "@/engines/product-knowledge";

/** Limiar abaixo do qual NÃO se deve pesquisar sem antes esclarecer. */
export const CLEAR_THRESHOLD = 0.7;
export const MIN_SEARCH_THRESHOLD = 0.3;

export type ConfidenceLevel = "clear" | "ambiguous" | "insufficient" | "impossible";

export interface ConfidenceVerdict {
  confidence: number; // 0..1
  level: ConfidenceLevel;
  reason: string;
  missingInformation: string[];
  knowledge: ProductKnowledge;
  /** Só true quando level === "clear": seguro pesquisar sem perguntar. */
  shouldSearch: boolean;
}

function hasSpecNumber(text: string): boolean {
  // i7, 32gb, 990, 2tb, 144hz... — sinais de que o pedido é específico.
  return /\b(i[3579]|ryzen|\d+\s?(gb|tb|hz|mp|w)|\d{3,})\b/i.test(text);
}

export function assessConfidence(text: string): ConfidenceVerdict {
  const knowledge = extractKnowledge(text);

  if (knowledge.impossible) {
    return {
      confidence: 0,
      level: "impossible",
      reason: knowledge.impossible.reason,
      missingInformation: [],
      knowledge,
      shouldSearch: false,
    };
  }

  const hasCategory = knowledge.category != null;
  const hasBrand = knowledge.brand != null;
  const hasModel = knowledge.model != null;
  const specific = hasModel || hasSpecNumber(text);

  // CLARO: modelo identificado, OU categoria + marca, OU categoria + spec numérica.
  if (hasModel || (hasCategory && hasBrand) || (hasCategory && specific)) {
    return {
      confidence: 0.9,
      level: "clear",
      reason: hasModel
        ? `Modelo reconhecido (${knowledge.model!.full}).`
        : hasCategory && hasBrand
          ? `Categoria (${knowledge.category}) e marca (${knowledge.brand}) reconhecidas.`
          : `Categoria (${knowledge.category}) com especificação técnica.`,
      missingInformation: [],
      knowledge,
      shouldSearch: true,
    };
  }

  // AMBÍGUO: só um sinal forte (categoria OU marca) — precisa esclarecer.
  if (hasCategory || hasBrand) {
    const missing: string[] = [];
    if (!hasCategory) missing.push("categoria / tipo de produto");
    if (!hasBrand) missing.push("marca ou modelo");
    return {
      confidence: 0.4,
      level: "ambiguous",
      reason: hasCategory
        ? `Categoria "${knowledge.category}" reconhecida, mas falta marca/modelo para precisar.`
        : `Marca "${knowledge.brand}" reconhecida, mas falta o tipo de produto.`,
      missingInformation: missing,
      knowledge,
      shouldSearch: false,
    };
  }

  // INSUFICIENTE: nada reconhecido — não dá para pesquisar com confiança.
  return {
    confidence: 0.15,
    level: "insufficient",
    reason: "Não reconheci categoria, marca nem modelo no que você enviou.",
    missingInformation: ["categoria / tipo de produto", "marca ou modelo"],
    knowledge,
    shouldSearch: false,
  };
}
