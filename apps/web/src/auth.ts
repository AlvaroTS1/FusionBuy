/**
 * Auth · NextAuth v5 (Auth.js) — Release Candidate 1.0, Objetivo 1
 * OAuth OFICIAL do Google. Nenhum sistema de usuário/senha próprio, nenhuma
 * recuperação de senha — login em um clique, exatamente como pedido.
 *
 * Sessão via JWT (sem tabela Session no banco — mais simples e suficiente
 * para "só Google"). O único efeito colateral no banco é um upsert do User
 * (id/email/nome/foto), usado para vincular Favoritos/Histórico/Memória.
 *
 * Sem credenciais reais configuradas (GOOGLE_CLIENT_ID/SECRET ausentes) ou
 * com FEATURE_AUTH desligada (padrão), o provider simplesmente não aparece —
 * o app continua 100% funcional em modo convidado (Objetivo 2).
 */
import { randomBytes } from "node:crypto";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { config } from "@/kernel/config";
import { features } from "@/kernel/feature-flags";
import { logger } from "@/kernel/logger";

const log = logger.child("auth");

// NextAuth exige um secret sempre (mesmo sem provider configurado — ele
// assina o CSRF token em toda chamada a /api/auth/*). Sem AUTH_SECRET real,
// gera um valor aleatório por processo (nunca hardcoded, nunca previsível) —
// login real exige AUTH_SECRET explícito de qualquer forma, então isso só
// evita o app quebrar antes de alguém configurar as credenciais de verdade.
const fallbackSecret = randomBytes(32).toString("hex");

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: config.auth.secret || fallbackSecret,
  session: { strategy: "jwt" },
  providers:
    features.auth && config.auth.googleEnabled
      ? [Google({ clientId: config.auth.googleId, clientSecret: config.auth.googleSecret })]
      : [],
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user }) {
      // "user" só existe no momento do login — upsert best-effort (nunca derruba o login).
      if (user?.email) {
        try {
          const { prisma } = await import("@/engines/product-index/prisma-client");
          const dbUser = await prisma.user.upsert({
            where: { email: user.email },
            update: { name: user.name ?? undefined, image: user.image ?? undefined },
            create: { email: user.email, name: user.name ?? null, image: user.image ?? null },
          });
          token.userId = dbUser.id;
        } catch (err) {
          log.warn("upsert de usuario falhou (login segue via JWT mesmo assim)", { err: String(err) });
          token.userId = token.userId ?? user.email;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) session.user.id = (token.userId as string) ?? "";
      return session;
    },
  },
});
