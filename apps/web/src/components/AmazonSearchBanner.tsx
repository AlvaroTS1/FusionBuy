import type { AmazonSearchMatch } from "@/engines/connectors/amazon-search";

/**
 * Amazon Search Provider (UI) — NUNCA um ProductCard: sem preço, imagem,
 * avaliação ou estoque, porque esses dados não existem numa página de busca
 * da Amazon. Mesmo padrão visual do selo "Loja Oficial" usado no AWIN.
 */
export function AmazonSearchBanner({ match }: { match: AmazonSearchMatch }) {
  return (
    <div className="surface mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 animate-rise-in">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
          🏬 Amazon Oficial
        </span>
        <p className="text-sm">Buscar na Amazon <span className="muted">(abre a busca da loja, não é um produto encontrado aqui)</span>.</p>
      </div>
      <a
        href={match.affiliateUrl}
        target="_blank"
        rel="sponsored noopener noreferrer"
        className="btn-primary min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold"
      >
        Buscar na Amazon
      </a>
    </div>
  );
}
