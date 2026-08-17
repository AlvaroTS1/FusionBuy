"use client";

/**
 * Release Candidate 1.0 (Objetivo 1): com OAuth do Google, "criar conta" e
 * "entrar" são a MESMA ação (o Google cria o usuário no primeiro login).
 * Mantido como rota própria só para não quebrar links existentes para /signup.
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SignupPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/login");
  }, [router]);
  return null;
}
