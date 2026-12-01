"use client";

/**
 * Rodapé legal (diagnóstico 01/12/2026, Semana 1 item 5): aviso de link de
 * afiliado (transparência/CDC) + links de Termos e Privacidade (LGPD).
 * Sempre visível na home — nunca escondido atrás de um clique.
 */
import Link from "next/link";
import { useT } from "@/i18n/context";

export function SiteFooter() {
  const dict = useT();
  return (
    <footer className="mx-auto mt-12 max-w-3xl px-4 pb-28 text-center text-xs text-[color:var(--muted)]">
      <p className="leading-relaxed">{dict.legal.affiliateNotice}</p>
      <nav className="mt-2 flex items-center justify-center gap-4">
        <Link href="/termos" className="underline underline-offset-2 hover:opacity-80">{dict.legal.terms}</Link>
        <Link href="/privacidade" className="underline underline-offset-2 hover:opacity-80">{dict.legal.privacy}</Link>
      </nav>
    </footer>
  );
}
