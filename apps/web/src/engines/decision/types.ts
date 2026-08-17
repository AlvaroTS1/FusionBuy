/**
 * Decision Engine · Contratos (Sprint 4)
 * Transforma Intent + resultados/ranking (+ perfil futuro) em uma DECISAO explicada.
 * Toda a logica e deterministica e vive no Fusion — o GPT nunca decide.
 */
import type { Product } from "@/engines/product-index/types";

export type DecisionCategory =
  | "melhor_escolha"
  | "custo_beneficio"
  | "premium"
  | "economica"
  | "iniciantes"
  | "profissionais";

export interface DecisionPick {
  category: DecisionCategory;
  label: string; // "Melhor escolha", "Custo-benefício", ...
  product: Product;
  justification: string; // frase deterministica, so com atributos reais
  evidence: string[]; // fatos usados (ex.: "nota 4.7", "R$ 199,90", "menor preço")
}

export interface EliminationReason {
  reason: string; // "acima do orçamento (R$ 500)"
  count: number;
  examples: string[]; // titulos de exemplo
}

export interface DecisionResult {
  headline: string; // resumo deterministico em 1 linha
  main: DecisionPick | null; // recomendacao principal (= melhor escolha)
  economic: DecisionPick | null; // alternativa economica
  premium: DecisionPick | null; // alternativa premium
  picks: DecisionPick[]; // todos os selos aplicaveis
  considered: number; // quantos entraram na decisao
  eliminated: { total: number; reasons: EliminationReason[] };
  naturalLanguage: string | null; // preenchido so se o GPT verbalizar (fora do core)
}

/** Perfil minimo (preparado para memoria do usuario; ainda opcional). */
export interface UserProfileLike {
  preferredBrands?: string[];
  priceBand?: { min?: number; max?: number };
  sizes?: Record<string, string>;
}

/**
 * Contexto opcional — PREPARADO para o futuro. Nenhum destes sinais e obrigatorio
 * e a decisao funciona sem eles. Quando existirem, entram como fatores adicionais.
 */
export interface DecisionContext {
  profile?: UserProfileLike | null;
  now?: Date;
  // Sinais futuros (estrutura pronta, ainda nao ponderados na logica atual):
  priceHistory?: Record<string, { min: number; max: number }>; // por productId
  stockByProduct?: Record<string, boolean>;
  deliveryDaysByProduct?: Record<string, number>;
  compatibility?: Record<string, boolean>;
}
