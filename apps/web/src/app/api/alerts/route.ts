/**
 * Alertas (Release Candidate 1.0 — Objetivo 9)
 * Registro real de acompanhamento (preço, estoque, favorito) — sem envio de
 * push ainda ("preparados mesmo que inicialmente sejam apenas registrados",
 * conforme pedido). Exige login: sem sessão, alertas não fazem sentido
 * (nada roda pra avisar um convidado entre visitas).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { config } from "@/kernel/config";
import { logger } from "@/kernel/logger";

export const dynamic = "force-dynamic";

const log = logger.child("alerts");

const CreateSchema = z.object({
  productId: z.string().min(1),
  kind: z.enum(["price_drop", "back_in_stock", "favorite_update"]),
  referencePriceBRL: z.number().positive().nullable().optional(),
});

async function getPrisma() {
  if (!config.database.enabled) return null;
  try {
    const { prisma } = await import("@/engines/product-index/prisma-client");
    return prisma;
  } catch {
    return null;
  }
}

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ alerts: [], reason: "guest" }, { status: 200 });

  const prisma = await getPrisma();
  if (!prisma) return NextResponse.json({ alerts: [], reason: "database_disabled" }, { status: 200 });

  try {
    const alerts = await prisma.priceAlert.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
    return NextResponse.json({ alerts });
  } catch (err) {
    log.warn("falha ao listar alertas", { err: String(err) });
    return NextResponse.json({ alerts: [], reason: "error" }, { status: 200 });
  }
}

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ ok: false, reason: "guest" }, { status: 401 });

  const prisma = await getPrisma();
  if (!prisma) return NextResponse.json({ ok: false, reason: "database_disabled" }, { status: 200 });

  try {
    const { productId, kind, referencePriceBRL } = CreateSchema.parse(await req.json());
    const existing = await prisma.priceAlert.findFirst({ where: { userId, productId, kind, triggeredAt: null } });
    if (existing) return NextResponse.json({ ok: true, alert: existing, created: false });

    const alert = await prisma.priceAlert.create({
      data: { userId, productId, kind, referencePriceBRL: referencePriceBRL ?? null },
    });
    return NextResponse.json({ ok: true, alert, created: true });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ ok: false, error: err.errors[0]?.message }, { status: 422 });
    }
    log.warn("falha ao criar alerta", { err: String(err) });
    return NextResponse.json({ ok: false, reason: "error" }, { status: 200 });
  }
}

export async function DELETE(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ ok: false, reason: "guest" }, { status: 401 });

  const prisma = await getPrisma();
  if (!prisma) return NextResponse.json({ ok: false, reason: "database_disabled" }, { status: 200 });

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "id ausente" }, { status: 422 });

  try {
    await prisma.priceAlert.deleteMany({ where: { id, userId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    log.warn("falha ao remover alerta", { err: String(err) });
    return NextResponse.json({ ok: false, reason: "error" }, { status: 200 });
  }
}
