/**
 * Contexto de busca (Sprint Apple — Objetivo 2)
 * 100% determinístico, zero IA. Observa só as últimas 10 buscas dos últimos
 * 30 minutos (Memory Engine já existente) para perceber quando o usuário está
 * "montando um PC" (SSD, Ryzen, RTX, placa-mãe, fonte, gabinete, monitor...) —
 * usado só para evitar perguntar de novo uma categoria ambígua (ex.: "monitor")
 * que já faz sentido dado o que a pessoa acabou de pesquisar. Nunca inventa
 * marca/uso — a busca segue exatamente com o texto que o usuário digitou.
 */
import { detectCategoryStrict } from "@/engines/product-knowledge";
import type { HistoryEntry } from "@/engines/memory/types";

const WINDOW_MS = 30 * 60 * 1000;
const MAX_RECENT = 10;
const PC_BUILD_CATEGORIES = new Set(["hardware", "monitor", "notebook"]);

/** Chaves do Intent Clarification Engine que pertencem a "montar um PC". */
export const PC_BUILD_CLARIFY_KEYS = new Set([
  "ssd", "hd", "memoria_ram", "processador", "placa_de_video", "fonte", "gabinete", "monitor", "mouse", "teclado",
]);

export interface BuildContext {
  active: boolean;
  categories: string[];
}

export function detectBuildContext(history: HistoryEntry[], now = Date.now()): BuildContext {
  const recent = history.filter((h) => now - new Date(h.at).getTime() <= WINDOW_MS).slice(0, MAX_RECENT);
  const hits: string[] = [];
  for (const h of recent) {
    const cat = detectCategoryStrict(h.query);
    if (cat && PC_BUILD_CATEGORIES.has(cat)) hits.push(cat);
  }
  return { active: hits.length >= 2, categories: [...new Set(hits)] };
}
