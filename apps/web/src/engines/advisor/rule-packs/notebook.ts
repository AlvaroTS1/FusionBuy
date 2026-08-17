import { bestPrice } from "@/engines/product-index/types";
import type { RulePack, RecommendationCard } from "../types";
import { textOf, matchesAny, countMatches } from "../keyword-match";

const CATEGORY_RE = /notebook|laptop/i;
const PROGRAMMING_USE_RE = /programa[cç][aã]o|programm|developer|desenvolv|c[oó]digo/i;
const PERFORMANCE_KEYWORDS = [/\bi9\b/i, /\bi7\b/i, /ryzen\s?9/i, /ryzen\s?7/i, /\brtx\b/i, /\b32\s?gb\b/i, /\b16\s?gb\b/i];
const BATTERY_KEYWORDS = [/bateria de longa dura[cç][aã]o/i, /long battery/i, /\d+\s?h(oras)?\s+de\s+bateria/i, /battery life/i];

/**
 * "notebook até 4000" (sem uso técnico específico) -> 5 cartões de
 * recomendação. "notebook para programação" (uso específico) -> checklist.
 * Nunca inventa specs: cada cartão só aparece se um produto real tiver sinal
 * genuíno (preço/nota/palavra-chave no próprio anúncio).
 */
export const notebookPack: RulePack = {
  id: "notebook",
  matches(intent) {
    return CATEGORY_RE.test(intent.category ?? "") || CATEGORY_RE.test(intent.rawText) || (intent.keywords ?? []).some((k) => CATEGORY_RE.test(k));
  },
  evaluate(intent, candidates) {
    const pool = candidates.filter((p) => CATEGORY_RE.test(p.category.name) || CATEGORY_RE.test(p.title));
    // Achado real em produção: pra "notebook para X" o Intent Engine popula
    // intent.goal (não intent.use) — confirmado com evidência, não hipótese.
    const useProgramming =
      PROGRAMMING_USE_RE.test(intent.use ?? "") || PROGRAMMING_USE_RE.test(intent.goal ?? "") || PROGRAMMING_USE_RE.test(intent.rawText);

    if (useProgramming) {
      return {
        packId: "notebook",
        cards: [],
        checklist: [
          { key: "ram16", label: "mínimo 16GB de RAM" },
          { key: "ssd", label: "SSD (não HD)" },
          { key: "cpu", label: "processador i5/Ryzen 5 ou superior" },
        ],
        highlights: [],
      };
    }

    const cards: RecommendationCard[] = [];
    const rated = pool.filter((p) => p.rating > 0 && Number.isFinite(bestPrice(p)) && bestPrice(p) > 0);

    if (rated.length > 0) {
      const byValue = [...rated].sort((a, b) => b.rating / bestPrice(b) - a.rating / bestPrice(a))[0];
      cards.push({ id: "value", icon: "💰", label: "Melhor custo-benefício", productId: byValue.id, reason: `nota ${byValue.rating.toFixed(1)} pelo melhor preço proporcional` });
    }

    const perf = pool
      .map((p) => ({ p, score: countMatches(textOf(p), PERFORMANCE_KEYWORDS) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)[0];
    if (perf) cards.push({ id: "performance", icon: "⚡", label: "Melhor desempenho", productId: perf.p.id, reason: "especificações de alto desempenho identificadas no anúncio" });

    const battery = pool.find((p) => matchesAny(textOf(p), BATTERY_KEYWORDS));
    if (battery) cards.push({ id: "battery", icon: "🔋", label: "Melhor autonomia", productId: battery.id, reason: "bateria de longa duração mencionada no anúncio" });

    if (rated.length > 0) {
      const byRating = [...rated].sort((a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount)[0];
      cards.push({ id: "rating", icon: "🏆", label: "Melhor avaliação", productId: byRating.id, reason: `nota ${byRating.rating.toFixed(1)} com ${byRating.ratingCount.toLocaleString("pt-BR")} avaliações` });
    }

    const withPrice = pool.filter((p) => Number.isFinite(bestPrice(p)));
    if (withPrice.length > 0) {
      const cheapest = [...withPrice].sort((a, b) => bestPrice(a) - bestPrice(b))[0];
      cards.push({ id: "price", icon: "🏷️", label: "Melhor preço", productId: cheapest.id, reason: "menor preço entre as opções analisadas" });
    }

    return { packId: "notebook", cards, checklist: [], highlights: [] };
  },
};
