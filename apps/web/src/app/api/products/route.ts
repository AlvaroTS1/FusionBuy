import { NextResponse } from "next/server";
import { z } from "zod";
import { getContainer } from "@/kernel/container";
import { toHttp } from "@/kernel/errors";

export const dynamic = "force-dynamic";

// Hidrata produtos por id — usado por comparacao e favoritos (client -> server).
const BodySchema = z.object({ ids: z.array(z.string()).min(1).max(50) });

export async function POST(req: Request) {
  try {
    const { ids } = BodySchema.parse(await req.json());
    const products = await getContainer().repo.byIds(ids);
    return NextResponse.json({ products });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: err.errors[0]?.message } }, { status: 422 });
    }
    const { status, body } = toHttp(err);
    return NextResponse.json(body, { status });
  }
}
