import { NextResponse } from "next/server";
import { z } from "zod";
import { getContainer } from "@/kernel/container";
import { toHttp } from "@/kernel/errors";
import { logger } from "@/kernel/logger";
import { DecisionEngine } from "@/engines/decision/decision-engine";
import { explainDecision } from "@/engines/decision/explain";
import { resolvePurchaseUrl } from "@/services/purchase-link-service";
import type { DecisionPick } from "@/engines/decision/types";
import { bestOffer, isDemoProduct } from "@/engines/product-index/types";
import { buildRecommendationAudit } from "@/engines/shopping-intelligence/audit-panel";
import { excludeInconsistent } from "@/engines/shopping-intelligence/consistency-detector";
import { extractKnowledge } from "@/engines/product-knowledge";
import { validateResults } from "@/engines/search-quality";
import { translateToCanonicalQuery } from "@/i18n/search/translate";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const BodySchema = z.object({ text: z.string().min(1).max(500) });

const engine = new DecisionEngine();

/**
 * Fusion Commerce Link Engine (Sprint 14): anexa resolvedPurchaseUrl ao produto
 * de um DecisionPick, sem alterar o contrato do Decision Engine (o objeto
 * devolvido é uma cópia só para a resposta HTTP).
 */
async function withResolvedUrl(pick: DecisionPick | null) {
  if (!pick) return null;
  const resolvedPurchaseUrl = await resolvePurchaseUrl(pick.product);
  return { ...pick, product: { ...pick.product, resolvedPurchaseUrl } };
}

export async function POST(req: Request) {
  const totalStart = Date.now();
  try {
    // Anti-DoS/custo (Operação Fortaleza): decisão aciona eBay + LLM (explain).
    const rl = rateLimit(req, "decision", 30, 60);
    if (!rl.ok) return tooManyRequests(rl.retryAfterSec);

    const { text: rawText } = BodySchema.parse(await req.json());
    // Fusion i18n Search Layer: mesma tradução local aplicada em /api/search —
    // camada ANTERIOR ao Intent/Query Engine, que esta rota não altera.
    const text = translateToCanonicalQuery(rawText);
    const { intent: intentEngine, search, llm } = getContainer();

    const intentStart = Date.now();
    const intent = await intentEngine.detect({ text });
    const intentMs = Date.now() - intentStart;

    // Produto impossível (Obj 5/8): não decide sobre algo que não existe.
    const knowledge = extractKnowledge(text);
    if (knowledge.impossible) {
      return NextResponse.json({
        intent,
        decision: { headline: knowledge.impossible.reason, main: null, economic: null, premium: null, picks: [], considered: 0, eliminated: { total: 0, reasons: [] }, naturalLanguage: null },
        analyzedProducts: [],
      });
    }

    // Busca o conjunto AMPLO (sem teto de preco): o Decision Engine e quem raciocina
    // sobre orcamento e reporta as eliminacoes.
    const searchStart = Date.now();
    const rawCandidates = await search.search({
      keywords: intent.keywords,
      category: intent.category,
      brand: intent.brand,
    });
    const searchMs = Date.now() - searchStart;

    // Search Quality Engine (Sprint Vision — Objetivos 14/15): antes de tudo,
    // descarta mídia/música e produtos de categoria errada. O Decision Engine
    // NUNCA deve raciocinar sobre um álbum quando o usuário pediu um notebook.
    const qualityChecked = validateResults({ category: knowledge.category, brand: knowledge.brand, text }, rawCandidates).kept;

    // Seed só como fallback (Sprint Omega Obj 7): se houver produto real, a
    // decisão nunca recomenda um item de demonstração (URL example.com).
    const realOnly = qualityChecked.filter((p) => !isDemoProduct(p));
    const usable = realOnly.length > 0 ? realOnly : qualityChecked;

    // Shopping Intelligence Engine (Objetivo 6): produtos com preço-outlier,
    // imagem-placeholder, oferta quebrada ou duplicata suspeita NUNCA chegam
    // a ser candidatos do Decision Engine — não é um filtro "escondido": o
    // audit abaixo reporta exatamente quantos foram excluídos e por quê.
    const candidates = excludeInconsistent(usable);

    const decisionStart = Date.now();
    const decision = engine.decide(intent, candidates);
    const decisionMs = Date.now() - decisionStart;
    decision.naturalLanguage = await explainDecision(decision, llm);

    logger.info("decision served", {
      considered: decision.considered,
      eliminated: decision.eliminated.total,
      main: decision.main?.product.id ?? null,
    });

    // Fusion Commerce Link Engine (Sprint 14): resolve a URL de compra da
    // recomendação principal e das alternativas. Invisível; nunca bloqueia.
    const [main, economic, premium] = await Promise.all([
      withResolvedUrl(decision.main),
      withResolvedUrl(decision.economic),
      withResolvedUrl(decision.premium),
    ]);

    // Transparencia (Objetivos 4/5/6): o "analyzed" mostrado no DecisionPanel
    // (considered + eliminated.total) e sempre === candidates.length. Ate
    // aqui, o usuario nao tinha como VER esses candidatos (o grid de busca
    // vem de uma consulta separada, com filtros diferentes). Expor a lista
    // real e so apresentacao — nao muda nada do Decision/Ranking Engine.
    //
    // Shopping Intelligence Engine (Objetivos 4 e 9): painel de auditoria e
    // metricas de performance, ambos so leitura sobre dados ja calculados —
    // nao alteram Search/Ranking/Decision Engine. rankMs nao e reportado: o
    // Ranking Engine e chamado DENTRO do Decision Engine (nao no route), e
    // medir ali exigiria tocar em decision-engine.ts.
    const audit = buildRecommendationAudit(decision, candidates, rawCandidates.length);
    const marketplaceWinner = decision.main ? (bestOffer(decision.main.product)?.connector ?? null) : null;

    return NextResponse.json({
      intent,
      decision: { ...decision, main, economic, premium },
      analyzedProducts: candidates,
      audit,
      marketplace: { winner: marketplaceWinner },
      timings: { intentMs, searchMs, decisionMs, totalMs: Date.now() - totalStart },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: err.errors[0]?.message } }, { status: 422 });
    }
    const { status, body } = toHttp(err);
    logger.error("decision failed", { err: String(err) });
    return NextResponse.json(body, { status });
  }
}
