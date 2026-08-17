/**
 * Shopping Intelligence Engine™ · Enriquecimento estruturado (Objetivo 12)
 * Endpoint NOVO — não substitui nem altera /api/search ou /api/decision.
 * Só chama o GPT quando: (1) a mesma feature flag que já existe no projeto
 * está ligada (features.llm — hoje desligada neste ambiente), (2) o LlmPort
 * está disponível, e (3) o detector de consulta complexa (regra pura, sem
 * custo) decidir que vale a pena. Resposta é SEMPRE estruturada
 * (IntentHints, contrato já existente do GPT Engine) — nunca texto livre.
 * O GPT nunca decide nada aqui; só devolve pistas que enriquecem o texto
 * antes de seguir para o Query Engine (inalterado).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { getContainer } from "@/kernel/container";
import { features } from "@/kernel/feature-flags";
import { logger } from "@/kernel/logger";
import { isComplexQuery } from "@/engines/shopping-intelligence/complex-query";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const BodySchema = z.object({ text: z.string().min(1).max(500) });

export async function POST(req: Request) {
  try {
    // Endpoint que chama a OpenAI SEM autenticação — limite apertado contra
    // abuso de custo/DoS financeiro (Operação Fortaleza; FEATURE_LLM=on em prod).
    const rl = rateLimit(req, "llm-enrich", 8, 60);
    if (!rl.ok) return tooManyRequests(rl.retryAfterSec);

    const { text } = BodySchema.parse(await req.json());
    const { llm } = getContainer();

    if (!features.llm || !llm.available || !isComplexQuery(text)) {
      return NextResponse.json({ enriched: null, reason: !features.llm || !llm.available ? "llm_disabled" : "not_complex" });
    }

    const hints = await llm.interpret(text);
    logger.info("shopping-intelligence enrich", { usedLlm: true, hasHints: Boolean(hints) });
    return NextResponse.json({ enriched: hints });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: err.errors[0]?.message } }, { status: 422 });
    }
    // Nunca derruba a busca por causa disso — falha aqui é sempre "sem enriquecimento".
    logger.warn("shopping-intelligence enrich failed", { err: String(err) });
    return NextResponse.json({ enriched: null, reason: "error" });
  }
}
