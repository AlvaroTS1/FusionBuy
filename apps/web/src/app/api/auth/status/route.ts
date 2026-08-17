import { NextResponse } from "next/server";
import { authStatus } from "@/engines/auth/auth-config";

export const dynamic = "force-dynamic";

// Expoe o modo de autenticacao atual (convidado x provedores configurados).
export async function GET() {
  return NextResponse.json(authStatus());
}
