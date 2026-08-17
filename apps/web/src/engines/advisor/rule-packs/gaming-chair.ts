import type { RulePack } from "../types";

const CADEIRA_RE = /cadeira/i;
const GAMER_RE = /gamer|gaming/i;

/** "Cadeira gamer" -> checklist do que verificar antes de comprar. */
export const gamingChairPack: RulePack = {
  id: "gaming-chair",
  matches(intent) {
    const text = `${intent.rawText} ${(intent.keywords ?? []).join(" ")} ${intent.category ?? ""}`;
    return CADEIRA_RE.test(text) && GAMER_RE.test(text);
  },
  evaluate() {
    return {
      packId: "gaming-chair",
      cards: [],
      checklist: [
        { key: "lombar", label: "ajuste lombar" },
        { key: "bracos", label: "ajuste de braços" },
        { key: "reclinacao", label: "reclinação" },
        { key: "peso", label: "peso suportado" },
      ],
      highlights: [],
    };
  },
};
