import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { health } from "@/kernel/health";
import { getContainer } from "@/kernel/container";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // Público: só liveness (monitor de uptime). Detalhes só com segredo de admin.
  if (!isAdminRequest(req)) return NextResponse.json({ ok: true });
  const report = health();
  let indexCount: number | null = null;
  try {
    indexCount = await getContainer().repo.count();
  } catch {
    indexCount = null;
  }
  const connectors = getContainer().connectors.status();
  return NextResponse.json({ ...report, indexCount, connectors });
}
