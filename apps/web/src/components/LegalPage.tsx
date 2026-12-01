import Link from "next/link";

/** Moldura simples para as páginas legais (Termos/Privacidade). Server component. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main id="main-content" className="mx-auto max-w-2xl px-5 py-10 text-sm leading-relaxed">
      <Link href="/" className="text-xs underline underline-offset-2 text-[color:var(--muted)]">← Fusion Buy</Link>
      <h1 className="mt-4 text-2xl font-semibold">{title}</h1>
      <p className="mt-1 text-xs text-[color:var(--muted)]">Última atualização: {updated}</p>
      <div className="legal mt-6 space-y-4 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mt-1">
        {children}
      </div>
    </main>
  );
}
