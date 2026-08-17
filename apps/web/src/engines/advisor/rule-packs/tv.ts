import type { RulePack, HighlightMatch } from "../types";
import { textOf } from "../keyword-match";

const CATEGORY_RE = /\btv\b|televis/i;
const CONSOLE_RE = /ps5|playstation\s?5|xbox|console/i;
const OLED_RE = /\boled\b/i;
const MINILED_RE = /mini\s?led/i;

/**
 * "TV para PS5" (ou Xbox/console) -> checklist técnico + destaque de
 * OLED/MiniLED entre os encontrados. Casa só pela INTENÇÃO da busca, nunca
 * pelo título dos candidatos (mesmo cuidado do pacote de SSD).
 */
export const tvPack: RulePack = {
  id: "tv-console",
  matches(intent) {
    const hasTvCategory = CATEGORY_RE.test(intent.category ?? "") || CATEGORY_RE.test(intent.rawText) || (intent.keywords ?? []).some((k) => CATEGORY_RE.test(k));
    const consoleContext =
      CONSOLE_RE.test(intent.rawText) || CONSOLE_RE.test(intent.use ?? "") || (intent.keywords ?? []).some((k) => CONSOLE_RE.test(k));
    return hasTvCategory && consoleContext;
  },
  evaluate(_intent, candidates) {
    const pool = candidates.filter((p) => CATEGORY_RE.test(p.category.name) || CATEGORY_RE.test(p.title));
    const oled = pool.filter((p) => OLED_RE.test(textOf(p))).map((p) => p.id);
    const miniled = pool.filter((p) => MINILED_RE.test(textOf(p))).map((p) => p.id);

    const highlights: HighlightMatch[] = [];
    if (oled.length > 0) highlights.push({ label: "OLED", productIds: oled });
    if (miniled.length > 0) highlights.push({ label: "MiniLED", productIds: miniled });

    return {
      packId: "tv-console",
      cards: [],
      checklist: [
        { key: "hdmi21", label: "HDMI 2.1" },
        { key: "120hz", label: "120Hz" },
        { key: "vrr", label: "VRR (taxa de atualização variável)" },
        { key: "allm", label: "ALLM (modo de baixa latência automático)" },
      ],
      highlights,
    };
  },
};
