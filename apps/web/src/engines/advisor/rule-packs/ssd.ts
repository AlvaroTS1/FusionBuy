import type { RulePack } from "../types";

const CATEGORY_RE = /\bssd\b/i;

/**
 * "SSD para jogos" (ou qualquer busca de SSD) -> checklist técnico padrão.
 * Casa só pela INTENÇÃO da busca (categoria/texto/keywords) — nunca pelo
 * título dos candidatos: "SSD" aparece como especificação em anúncios de
 * notebook o tempo todo, e isso dispararia o pacote errado por engano (bug
 * real encontrado pelos próprios testes).
 */
export const ssdPack: RulePack = {
  id: "ssd",
  matches(intent) {
    return CATEGORY_RE.test(intent.category ?? "") || CATEGORY_RE.test(intent.rawText) || (intent.keywords ?? []).some((k) => CATEGORY_RE.test(k));
  },
  evaluate() {
    return {
      packId: "ssd",
      cards: [],
      checklist: [
        { key: "nvme", label: "NVMe" },
        { key: "pcie4", label: "PCIe 4.0" },
        { key: "1tb", label: "mínimo 1TB" },
        { key: "speed", label: "boa velocidade de leitura/gravação" },
      ],
      highlights: [],
    };
  },
};
