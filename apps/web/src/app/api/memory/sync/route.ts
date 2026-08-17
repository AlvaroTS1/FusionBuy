/**
 * Memory Sync (Release Candidate 1.0 — Objetivos 3/4/10)
 * Único endpoint novo que torna o Memory Engine "permanente": o cliente
 * (localStorage) continua sendo a fonte rápida; este endpoint é a cópia
 * durável por usuário. Sem sessão (convidado) -> 401 silencioso, o cliente
 * simplesmente não sincroniza (Objetivo 2: login nunca é obrigatório).
 * Sem DATABASE_URL configurado -> mesma coisa, nunca derruba o app.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { config } from "@/kernel/config";
import { logger } from "@/kernel/logger";
import { emptySnapshot, type MemorySnapshot } from "@/engines/memory/types";

export const dynamic = "force-dynamic";

const log = logger.child("memory-sync");

const SnapshotSchema = z.object({
  history: z.array(z.unknown()).default([]),
  favorites: z.array(z.unknown()).default([]),
  collections: z.array(z.unknown()).default([]),
  preferences: z.unknown(),
  viewed: z.array(z.string()).default([]),
  comparisons: z.array(z.array(z.string())).default([]),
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
  if (!userId) return NextResponse.json({ snapshot: null, reason: "guest" }, { status: 200 });

  const prisma = await getPrisma();
  if (!prisma) return NextResponse.json({ snapshot: null, reason: "database_disabled" }, { status: 200 });

  try {
    const row = await prisma.memorySnapshot.findUnique({ where: { userId } });
    return NextResponse.json({ snapshot: row ? (row.data as unknown as MemorySnapshot) : null });
  } catch (err) {
    log.warn("falha ao carregar snapshot (cliente segue com localStorage)", { err: String(err) });
    return NextResponse.json({ snapshot: null, reason: "error" }, { status: 200 });
  }
}

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ ok: false, reason: "guest" }, { status: 401 });

  const prisma = await getPrisma();
  if (!prisma) return NextResponse.json({ ok: false, reason: "database_disabled" }, { status: 200 });

  try {
    const body = await req.json();
    const snapshot = SnapshotSchema.parse(body.snapshot ?? emptySnapshot());
    // Prisma.Json exige um valor JSON "puro" — a serializacao normaliza o
    // shape (o snapshot ja e um DTO simples, nunca contem funcao/classe).
    const jsonData = JSON.parse(JSON.stringify(snapshot));
    await prisma.memorySnapshot.upsert({
      where: { userId },
      update: { data: jsonData },
      create: { userId, data: jsonData },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    log.warn("falha ao salvar snapshot (nao bloqueia o uso local)", { err: String(err) });
    return NextResponse.json({ ok: false, reason: "error" }, { status: 200 });
  }
}
