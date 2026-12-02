import { NextResponse } from "next/server";
import { z } from "zod";
import { getContainer } from "@/kernel/container";
import { toHttp } from "@/kernel/errors";
import { logger } from "@/kernel/logger";
import { resolvePurchaseUrls } from "@/services/purchase-link-service";
import { excludeInconsistent } from "@/engines/shopping-intelligence/consistency-detector";
import { amazonSearchProvider } from "@/engines/connectors/amazon-search";
import { shouldShowShortcutsFirst } from "@/lib/search-ordering";
import { matchAliExpressSearch } from "@/engines/connectors/aliexpress-search";
import { matchMercadoLivreSearch } from "@/engines/connectors/mercadolivre-search";
import { translateToCanonicalQuery } from "@/i18n/search/translate";
import { ruleAdvisor } from "@/engines/advisor";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { isImportOnly } from "@/lib/import-demotion";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const BodySchema = z.object({
  text: z.string().max(500).optional().default(""),
  imageBase64: z.string().nullable().optional(),
  imageMime: z.string().nullable().optional(),
  sort: z.enum(["relevance", "price_asc", "rating", "popularity"]).optional(),
  // Discovery Panel V2 — faixa de preço estruturada (clicada no painel), nunca
  // concatenada no texto. Ausente = comportamento de sempre (preço só do texto).
  priceMin: z.number().nullable().optional(),
  priceMax: z.number().nullable().optional(),
}).refine((body) => Boolean(body.text.trim()) || Boolean(body.imageBase64), {
  message: "Envie um texto ou uma imagem.",
  path: ["text"],
});

export async function POST(req: Request) {
  const totalStart = Date.now();
  try {
    // Anti-DoS/abuso de quota (Operação Fortaleza): busca aciona eBay + DB.
    const rl = rateLimit(req, "search", 40, 60);
    if (!rl.ok) return tooManyRequests(rl.retryAfterSec);

    const json = await req.json();
    const body = BodySchema.parse(json);

    const { discovery, connectors } = getContainer();

    // Fusion i18n Search Layer: usuário escreve em qualquer um dos 6 idiomas
    // -> Canonical Query em português (idioma que os engines já entendem).
    // Camada ANTERIOR ao Query Engine — nunca o altera. 100% local/sem IA.
    const canonicalText = translateToCanonicalQuery(body.text);

    const discoverStart = Date.now();
    const result = await discovery.discover({
      text: canonicalText,
      imageBase64: body.imageBase64 ?? null,
      imageMime: body.imageMime ?? null,
      sort: body.sort,
      priceMin: body.priceMin,
      priceMax: body.priceMax,
    });
    // Um único tempo (não intent/search/rank separados): discover() encapsula
    // as três etapas dentro do DiscoveryService, que esta Sprint não altera.
    const discoverMs = Date.now() - discoverStart;

    // Shopping Intelligence Engine (Objetivo 6): nunca recomenda produto com
    // preço-outlier, imagem-placeholder, oferta quebrada ou duplicata
    // suspeita — filtra só a apresentação (não toca Search/Ranking Engine).
    const consistentIds = new Set(excludeInconsistent(result.results.map((r) => r.product)).map((p) => p.id));
    const shownResults = result.results.filter((r) => consistentIds.has(r.product.id));

    logger.info("search served", { correlationId: result.correlationId, count: shownResults.length, excludedInconsistent: result.results.length - shownResults.length });

    // Fusion Commerce Link Engine (Sprint 14): resolve a URL de compra de cada
    // resultado. Invisível e transparente — em falha/demora, cai na URL original.
    const resolvedUrls = await resolvePurchaseUrls(shownResults.map((r) => r.product));

    // Amazon Search Provider: ação comercial paralela, nunca um produto —
    // roda sobre a MESMA query já resolvida (foto/voz/texto), sem tocar
    // Query/Search/Ranking/Decision Engine.
    const amazonSearch = amazonSearchProvider.match(result.effectiveQuery || body.text.trim());
    // AliExpress (Awin 18879): atalho de busca com deeplink rastreado — feeds
    // em inglês não são importados (ver aliexpress-search/index.ts).
    const aliexpressSearch = matchAliExpressSearch(result.effectiveQuery || body.text.trim());
    // Mercado Livre: atalho para a busca pública; afiliado só se comprovado
    // (ver mercadolivre-search/index.ts). Nunca usa a API de desenvolvedor.
    const mercadolivreSearch = await matchMercadoLivreSearch(result.effectiveQuery || body.text.trim()).catch(() => null);

    // Fusion Buy Advisor (plano gratuito): 100% determinístico, síncrono,
    // zero IA, zero chamada extra — só lê intent+resultados já prontos.
    const advisor = ruleAdvisor.evaluate(result.intent, shownResults.map((r) => r.product));

    return NextResponse.json({
      correlationId: result.correlationId,
      intent: result.intent,
      summary: result.summary,
      usedLlm: result.usedLlm,
      connectors: connectors.status(),
      results: shownResults.map((r, i) => ({ ...r.product, _score: r.score, _reason: r.reason, resolvedPurchaseUrl: resolvedUrls[i], isImport: isImportOnly(r.product) })),
      timings: { discoverMs, totalMs: Date.now() - totalStart },
      // Sprint Vision — explicabilidade (Objetivo 17) e visão (Objetivos 3/13).
      vision: result.visionAnalysis,
      visionUnavailable: result.visionUnavailable,
      visionBlockedReason: result.visionBlockedReason,
      visionMessage: result.visionMessage,
      effectiveQuery: result.effectiveQuery,
      qualityDiscarded: result.qualityDiscarded,
      // Operação Loja Oficial (Objetivo 8) — auditoria por origem, aditivo.
      sources: result.sources,
      // Amazon Search Provider — ação comercial, nunca um produto (aditivo).
      amazonSearch,
      // AliExpress — atalho de busca (importado), nunca um produto (aditivo).
      aliexpressSearch,
      // Mercado Livre — atalho de busca, nunca um produto (aditivo).
      mercadolivreSearch,
      // Qualidade de Busca (02/12/2026): sem produto certo confirmado no topo
      // (vazio ou faixa de relevância < 3) → atalhos oficiais ANTES da lista.
      shortcutsFirst: shouldShowShortcutsFirst(shownResults),
      // Fusion Buy Advisor — recomendações/checklist determinísticos (aditivo).
      advisor,
      // Fusion Discovery Experience (FSKE) — painel de refinamento guiado.
      discoveryPanel: result.discoveryPanel,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: err.errors[0]?.message } }, { status: 422 });
    }
    const { status, body } = toHttp(err);
    logger.error("search failed", { err: String(err) });
    return NextResponse.json(body, { status });
  }
}
