"use client";

/**
 * Identity (Release Candidate 1.0 — Objetivos 1/2)
 * Modo CONVIDADO por padrão (nunca removido, nunca bloqueado). Autenticação
 * real é SOMENTE Google OAuth via NextAuth/Auth.js (src/auth.ts) — nenhum
 * usuário/senha/recuperação de senha próprios. Este módulo só traduz a
 * sessão do NextAuth para o formato que o resto do app já consumia.
 */
import { useSession, signOut as nextAuthSignOut } from "next-auth/react";

export type Identity =
  | { kind: "guest" }
  | { kind: "authenticated"; name: string; email: string; image: string | null };

export function useIdentity(): Identity {
  const { data: session } = useSession();
  if (session?.user?.email) {
    return {
      kind: "authenticated",
      name: session.user.name ?? session.user.email.split("@")[0],
      email: session.user.email,
      image: session.user.image ?? null,
    };
  }
  return { kind: "guest" };
}

export function signOut(): void {
  void nextAuthSignOut({ callbackUrl: "/" });
}
