/**
 * Intent Engine · Contratos (Fase 2)
 * Transforma linguagem natural (e dicas de imagem) em intencao de compra estruturada.
 * O Intent NUNCA pesquisa nem conhece lojas.
 */
import { z } from "zod";

export const PurchaseIntentSchema = z.object({
  rawText: z.string(),
  keywords: z.array(z.string()).default([]),
  category: z.string().nullable().default(null),
  brand: z.string().nullable().default(null),
  priceMax: z.number().positive().nullable().default(null),
  priceMin: z.number().positive().nullable().default(null),
  attributes: z.record(z.string()).default({}),
  goal: z.string().nullable().default(null),
  confidence: z.number().min(0).max(1).default(0.5),
  source: z.enum(["rules", "llm", "hybrid"]).default("rules"),
  // Sprint 6 — entidades adicionais (OPCIONAIS e retrocompatíveis).
  model: z.string().nullable().default(null),
  color: z.string().nullable().default(null),
  gender: z.string().nullable().default(null),
  sport: z.string().nullable().default(null),
  use: z.string().nullable().default(null),
  features: z.array(z.string()).default([]),
  restrictions: z.array(z.string()).default([]),
});

export type PurchaseIntent = z.infer<typeof PurchaseIntentSchema>;

export interface IntentInput {
  text: string;
  imageHint?: string | null; // descricao textual extraida de uma imagem (Vision/GPT)
  correlationId?: string;
}
