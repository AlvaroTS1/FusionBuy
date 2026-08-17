/**
 * Awin · Feed Parser (Sprint 15)
 * O feed "Enhanced (Google Format)" é JSON Lines: um objeto JSON válido por
 * linha (confirmado em help.awin.com/apidocs/retail-publisher-productapidocumentation-1).
 * Função pura — linhas malformadas são descartadas, nunca lançam.
 */
import type { AwinFeedProduct } from "./types";

export function parseAwinFeedJsonl(text: string): AwinFeedProduct[] {
  const out: AwinFeedProduct[] = [];
  const lines = text.split("\n");
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj === "object" && typeof obj.id === "string" && typeof obj.title === "string" && typeof obj.link === "string") {
        out.push(obj as AwinFeedProduct);
      }
    } catch {
      // linha malformada / linha de erro no fim do stream — descarta, nunca lança
    }
  }
  return out;
}
