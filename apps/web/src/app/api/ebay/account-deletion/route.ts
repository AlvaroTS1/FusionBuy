/**
 * eBay Compliance · Marketplace Account Deletion/Closure Notifications
 * Endpoint oficial exigido pelo eBay Developers Program
 * (developer.ebay.com/marketplace-account-deletion). Modulo 100% aditivo —
 * nao depende de nenhum Engine/Connector/UI existente do Fusion Buy.
 *
 * GET  ?challenge_code=xxx -> { challengeResponse } (validacao do endpoint)
 * POST notificacao real de exclusao de conta -> 200 OK imediato
 *
 * Nunca loga/armazena dados pessoais (username/userId/eiasToken) — apenas
 * notificationId e eventDate. Nunca lanca — falhas retornam status controlado,
 * o resto do Fusion Buy nunca e afetado por este modulo.
 */
import { NextResponse } from "next/server";
import { logger } from "@/kernel/logger";
import { computeChallengeResponse } from "@/engines/ebay-compliance/challenge";
import { ebayComplianceConfig, extractLoggableFields } from "@/engines/ebay-compliance/validator";
import type { EbayAccountDeletionPayload } from "@/engines/ebay-compliance/types";

export const dynamic = "force-dynamic";

const log = logger.child("ebay-compliance");

export async function GET(req: Request) {
  const challengeCode = new URL(req.url).searchParams.get("challenge_code");
  if (!challengeCode) {
    return NextResponse.json({ error: "challenge_code ausente" }, { status: 400, headers: { "Content-Type": "application/json" } });
  }

  const verificationToken = ebayComplianceConfig.verificationToken();
  const endpoint = ebayComplianceConfig.notificationEndpoint();
  if (!verificationToken || !endpoint) {
    log.warn("challenge recebido sem EBAY_VERIFICATION_TOKEN/EBAY_NOTIFICATION_ENDPOINT configurados");
    return NextResponse.json(
      { error: "EBAY_VERIFICATION_TOKEN e/ou EBAY_NOTIFICATION_ENDPOINT nao configurados" },
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  const challengeResponse = computeChallengeResponse(challengeCode, verificationToken, endpoint);
  return NextResponse.json({ challengeResponse }, { status: 200, headers: { "Content-Type": "application/json" } });
}

export async function POST(req: Request) {
  try {
    const payload = (await req.json()) as EbayAccountDeletionPayload;
    const { notificationId, eventDate } = extractLoggableFields(payload);
    log.info("account deletion notification recebida", { notificationId, eventDate });
  } catch {
    log.warn("account deletion notification: payload invalido ou vazio (ignorado, sem impacto)");
  }
  return NextResponse.json({}, { status: 200, headers: { "Content-Type": "application/json" } });
}
