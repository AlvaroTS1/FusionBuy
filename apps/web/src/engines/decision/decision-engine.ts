/**
 * Decision Engine (Sprint 4) · Consultor especialista deterministico
 * Recebe Intent + candidatos (resultados/ranking) e produz uma DECISAO explicada:
 * recomendacao principal + alternativas econômica/premium + selos + eliminacoes.
 *
 * Regras de ouro:
 *  - A decisao NUNCA depende do GPT. Toda a logica vive aqui.
 *  - Justificativas usam SOMENTE atributos reais (nunca inventa dados).
 */
import { brl } from "@/lib/format";
import { bestPrice, type Product } from "@/engines/product-index/types";
import { rank } from "@/engines/ranking/ranking-engine";
import type { PurchaseIntent } from "@/engines/intent/types";
import type {
  DecisionCategory,
  DecisionContext,
  DecisionPick,
  DecisionResult,
  EliminationReason,
} from "./types";

const LABEL: Record<DecisionCategory, string> = {
  melhor_escolha: "Melhor escolha",
  custo_beneficio: "Custo-benefício",
  premium: "Escolha premium",
  economica: "Escolha econômica",
  iniciantes: "Escolha para iniciantes",
  profissionais: "Escolha para profissionais",
};

const hasPrice = (p: Product) => Number.isFinite(bestPrice(p));
const hasRating = (p: Product) => p.rating > 0 && p.ratingCount > 0;
const inStock = (p: Product) => p.offers.some((o) => o.inStock);

/** Valor (custo-benefício): avaliacao por real; sem nota, cai para inverso do preco. */
function value(p: Product): number {
  const price = bestPrice(p);
  if (!Number.isFinite(price) || price <= 0) return 0;
  return hasRating(p) ? (p.rating * Math.log10(p.ratingCount + 10)) / price : 1 / price;
}

/** Fatos reais e curtos para compor evidencias/justificativas. */
function facts(p: Product): { price?: string; rating?: string; reviews?: string; sold?: string } {
  const out: { price?: string; rating?: string; reviews?: string; sold?: string } = {};
  if (hasPrice(p)) out.price = brl(bestPrice(p));
  if (hasRating(p)) {
    out.rating = `nota ${p.rating.toFixed(1)}`;
    out.reviews = `${p.ratingCount.toLocaleString("pt-BR")} avaliações`;
  }
  if (p.popularity >= 80) out.sold = "muito procurado";
  return out;
}

function makePick(category: DecisionCategory, product: Product, justification: string): DecisionPick {
  const f = facts(product);
  const evidence = [f.price, f.rating, f.reviews, f.sold].filter(Boolean) as string[];
  return { category, label: LABEL[category], product, justification, evidence };
}

/** Aplica restricoes da intencao e devolve sobreviventes + eliminacoes explicadas. */
function screen(intent: PurchaseIntent, candidates: Product[]): { survivors: Product[]; eliminated: EliminationReason[] } {
  const buckets = new Map<string, { reason: string; examples: string[] }>();
  const add = (key: string, reason: string, title: string) => {
    const b = buckets.get(key) ?? { reason, examples: [] };
    if (b.examples.length < 3) b.examples.push(title);
    buckets.set(key, b);
  };

  const survivors: Product[] = [];
  for (const p of candidates) {
    if (!hasPrice(p)) {
      add("no_offer", "sem oferta/preço disponível", p.title);
      continue;
    }
    if (intent.priceMax != null && bestPrice(p) > intent.priceMax) {
      add("budget", `ultrapassavam seu orçamento (${brl(intent.priceMax)})`, p.title);
      continue;
    }
    if (intent.brand && p.brand.name.toLowerCase() !== intent.brand.toLowerCase()) {
      add("brand", `não eram da marca desejada (${intent.brand})`, p.title);
      continue;
    }
    if (!inStock(p) && p.offers.length > 0) {
      add("stock", "estavam sem estoque", p.title);
      continue;
    }
    survivors.push(p);
  }

  const eliminated: EliminationReason[] = Array.from(buckets.values()).map((b) => ({
    reason: b.reason,
    count: countByReason(candidates, intent, b.reason),
    examples: b.examples,
  }));
  return { survivors, eliminated };
}

/** Conta quantos candidatos caem em cada motivo (para o total exato por motivo). */
function countByReason(candidates: Product[], intent: PurchaseIntent, reason: string): number {
  return candidates.filter((p) => {
    if (!hasPrice(p)) return reason.startsWith("sem oferta");
    if (intent.priceMax != null && bestPrice(p) > intent.priceMax) return reason.startsWith("ultrapassavam");
    if (intent.brand && p.brand.name.toLowerCase() !== intent.brand.toLowerCase()) return reason.startsWith("não eram");
    if (!inStock(p) && p.offers.length > 0) return reason.startsWith("estavam sem");
    return false;
  }).length;
}

function budgetClause(intent: PurchaseIntent): string {
  return intent.priceMax != null ? ` abaixo de ${brl(intent.priceMax)}` : "";
}

export class DecisionEngine {
  /**
   * Produz a decisao. `context` e opcional e preparado para sinais futuros
   * (memoria, historico de preco, estoque, entrega, compatibilidade).
   */
  decide(intent: PurchaseIntent, candidates: Product[], _context: DecisionContext = {}): DecisionResult {
    const { survivors, eliminated } = screen(intent, candidates);
    const eliminatedTotal = candidates.length - survivors.length;

    if (survivors.length === 0) {
      return {
        headline:
          candidates.length === 0
            ? "Nenhum produto disponível para avaliar."
            : `Todos os ${candidates.length} produtos foram descartados pelos seus critérios.`,
        main: null,
        economic: null,
        premium: null,
        picks: [],
        considered: 0,
        eliminated: { total: eliminatedTotal, reasons: eliminated },
        naturalLanguage: null,
      };
    }

    const n = survivors.length;
    const clause = budgetClause(intent);

    // Ordenacoes deterministicas.
    const byScore = rank(survivors, "relevance"); // reutiliza o Ranking Engine
    const byPrice = [...survivors].sort((a, b) => bestPrice(a) - bestPrice(b));
    const byPriceDesc = [...byPrice].reverse();
    const byValue = [...survivors].sort((a, b) => value(b) - value(a));
    const byRating = [...survivors].sort(
      (a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount || b.popularity - a.popularity,
    );
    const byReviews = [...survivors].sort((a, b) => b.ratingCount - a.ratingCount || bestPrice(a) - bestPrice(b));

    // MELHOR ESCOLHA = topo do ranking do sistema.
    const bestProduct = byScore[0].product;
    const bf = facts(bestProduct);
    const opcoes = n === 1 ? "a 1 opção" : `as ${n} opções`;
    const bestWhy =
      `Melhor equilíbrio entre preço, avaliação e procura entre ${opcoes}${clause}` +
      (bf.price ? ` — ${bf.price}` : "") +
      (bf.rating ? `, ${bf.rating}` : "") +
      ".";
    const main = makePick("melhor_escolha", bestProduct, bestWhy);

    // CUSTO-BENEFICIO.
    const cbProduct = byValue[0];
    const cbf = facts(cbProduct);
    const cbWhy = hasRating(cbProduct)
      ? `Melhor relação avaliação/preço: ${cbf.rating} por ${cbf.price}.`
      : `Melhor relação entre entrega e preço: ${cbf.price}.`;
    const custoBeneficio = makePick("custo_beneficio", cbProduct, cbWhy);

    // ECONOMICA = menor preco.
    const ecoProduct = byPrice[0];
    const ef = facts(ecoProduct);
    const ecoWhy =
      `Menor preço da seleção${clause}: ${ef.price}` + (ef.rating ? ` mantendo ${ef.rating}.` : ".");
    const economica = makePick("economica", ecoProduct, ecoWhy);

    // PREMIUM = maior preco (topo de faixa), citando nota se real.
    const premProduct = byPriceDesc[0];
    const pf = facts(premProduct);
    const premWhy =
      `Opção premium: maior faixa de preço da seleção (${pf.price})` + (pf.rating ? `, com ${pf.rating}.` : ".");
    const premiumPick = makePick("premium", premProduct, premWhy);

    // INICIANTES = acessivel e muito avaliado (seguro para comecar).
    const cheaperHalf = byPrice.slice(0, Math.max(1, Math.ceil(n / 2)));
    const iniProduct = [...cheaperHalf].sort((a, b) => b.ratingCount - a.ratingCount)[0];
    const inf = facts(iniProduct);
    const iniWhy =
      `Acessível (${inf.price})` +
      (inf.reviews ? ` e o mais avaliado entre os econômicos (${inf.reviews})` : "") +
      " — escolha segura para começar.";
    const iniciantes = makePick("iniciantes", iniProduct, iniWhy);

    // PROFISSIONAIS = maior avaliacao (foco em qualidade/desempenho).
    const proProduct = byRating[0];
    const prf = facts(proProduct);
    const proWhy = hasRating(proProduct)
      ? `Foco em desempenho: maior avaliação da seleção (${prf.rating}, ${prf.reviews}).`
      : `Foco em desempenho: item mais procurado da seleção.`;
    const profissionais = makePick("profissionais", proProduct, proWhy);

    // Alternativas distintas da principal (quando possivel).
    const economicAlt = distinctPick(economica, main, byPrice, "economica", (p) =>
      `Alternativa econômica: ${facts(p).price}${facts(p).rating ? `, ${facts(p).rating}` : ""}.`,
    );
    const premiumAlt = distinctPick(premiumPick, main, byPriceDesc, "premium", (p) =>
      `Alternativa premium: ${facts(p).price}${facts(p).rating ? `, ${facts(p).rating}` : ""}.`,
    );

    // Conjunto completo de selos (um produto pode legitimamente ter mais de um).
    const picks = [main, custoBeneficio, economica, premiumPick, iniciantes, profissionais];

    const headline =
      `Analisei ${candidates.length} produto(s), considerei ${n} e recomendo: ${bestProduct.title}.` +
      (eliminatedTotal > 0 ? ` (${eliminatedTotal} descartado(s).)` : "");

    return {
      headline,
      main,
      economic: economicAlt,
      premium: premiumAlt,
      picks,
      considered: n,
      eliminated: { total: eliminatedTotal, reasons: eliminated },
      naturalLanguage: null,
    };
  }
}

/** Escolhe o melhor item da lista que NAO seja o produto principal. */
function distinctPick(
  base: DecisionPick,
  main: DecisionPick,
  ordered: Product[],
  category: DecisionCategory,
  why: (p: Product) => string,
): DecisionPick | null {
  if (base.product.id !== main.product.id) return { ...base, justification: why(base.product) };
  const alt = ordered.find((p) => p.id !== main.product.id);
  return alt ? makePick(category, alt, why(alt)) : null;
}
