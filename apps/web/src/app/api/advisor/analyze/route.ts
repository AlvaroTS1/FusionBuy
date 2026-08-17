/**
 * POST /api/advisor/analyze — "Análise Inteligente" (Fusion Buy Passport).
 * Exclusiva de assinantes (verificação server-side, nunca confia no
 * cliente). Reaproveita o MESMO LlmPort/container já usados pelo Decision
 * Engine — nenhuma integração de IA nova. Recalcula intent+candidatos pela
 * MESMA DiscoveryService de /api/search (nunca confia em produtos vindos do
 * cliente para montar o prompt).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { getContainer } from "@/kernel/container";
import { toHttp } from "@/kernel/errors";
import { logger } from "@/kernel/logger";
import { isPassportActive } from "@/services/passport-entitlement";
import { ruleAdvisor, LlmAiAdvisor } from "@/engines/advisor";
import { translateToCanonicalQuery } from "@/i18n/search/translate";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const BodySchema = z.object({
  text: z.string().min(1).max(500),
  deviceId: z.string().nullable().optional(),
});

export async function POST(req: Request) {
  try {
    // Limita ANTES da verificação de Passport (que consulta a Stripe) + da IA.
    const rl = rateLimit(req, "advisor", 12, 60);
    if (!rl.ok) return tooManyRequests(rl.retryAfterSec);

    const body = BodySchema.parse(await req.json());

    const active = await isPassportActive(body.deviceId ?? null);
    if (!active) return NextResponse.json({ available: false, reason: "not_passport" }, { status: 403 });

    const { discovery, llm } = getContainer();
    const aiAdvisor = new LlmAiAdvisor(llm);
    if (!aiAdvisor.available) return NextResponse.json({ available: false, reason: "llm_unavailable" });

    const canonicalText = translateToCanonicalQuery(body.text);
    const result = await discovery.discover({ text: canonicalText, imageBase64: null, imageMime: null });
    const products = result.results.map((r) => r.product);

    const ruleResult = ruleAdvisor.evaluate(result.intent, products);
    const analysis = await aiAdvisor.analyze(result.intent, products, ruleResult);
    if (!analysis) return NextResponse.json({ available: false, reason: "no_analysis" });

    return NextResponse.json({ available: true, analysis });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: err.errors[0]?.message } }, { status: 422 });
    }
    const { status, body } = toHttp(err);
    logger.error("advisor analyze failed", { err: String(err) });
    return NextResponse.json(body, { status });
  }
}
