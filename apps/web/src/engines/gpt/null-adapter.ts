/**
 * GPT · Null adapter
 * Usado quando nao ha chave da LLM. O sistema continua 100% funcional
 * (Intent cai para regras; resumos ficam desligados).
 */
import type { LlmPort } from "./llm-port";

export const nullLlm: LlmPort = {
  available: false,
  async interpret() {
    return null;
  },
  async analyzeImage() {
    return null;
  },
  async summarize() {
    return null;
  },
};
