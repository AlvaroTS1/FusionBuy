import { NextResponse } from "next/server";
import { health } from "@/kernel/health";
import { getContainer } from "@/kernel/container";

export const dynamic = "force-dynamic";

export async function GET() {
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
