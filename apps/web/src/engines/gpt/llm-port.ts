/**
 * GPT · Porta de LLM (Fase 7)
 * A LLM NUNCA decide. Ela apenas: interpreta, resume, explica e gera linguagem natural.
 * Regras de negocio, catalogo e busca ficam FORA da LLM.
 */

export interface IntentHints {
  keywords: string[];
  category: string | null;
  brand: string | null;
  priceMax: number | null;
  attributes: Record<string, string>;
  goal: string | null;
}

export interface LlmPort {
  readonly available: boolean;

  /** Interpreta texto do usuario em dicas estruturadas (nao decide nada). */
  interpret(text: string): Promise<IntentHints | null>;

  /**
   * Analise ESTRUTURADA de imagem (Sprint Vision — Objetivos 3/13): devolve
   * SOMENTE JSON com categoria/marca/modelo/cores/texto(OCR)/logos/confidence.
   * Nunca texto livre, nunca conversa. Retorna null se o modelo nao entender.
   */
  analyzeImage(imageBase64: string, mime: string): Promise<import("@/engines/vision/analysis").VisionAnalysis | null>;

  /** Gera um resumo curto e amigavel dos resultados (linguagem natural). */
  summarize(prompt: string): Promise<string | null>;
}
