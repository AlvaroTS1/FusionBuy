import type { MercadoLivreSearchMatch } from "@/engines/connectors/mercadolivre-search";

/**
 * Atalho para a busca do Mercado Livre. Nunca um ProductCard: sem preço,
 * imagem ou estoque. rel="sponsored" só quando o link é de afiliado
 * comprovado; sem comissão, é um link comum (nofollow).
 */
export function MercadoLivreSearchBanner({ match }: { match: MercadoLivreSearchMatch }) {
  return (
    <div className="surface mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 animate-rise-in">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-yellow-400/15 px-2 py-1 text-[11px] font-semibold text-yellow-700 dark:text-yellow-300">
          🛒 Mercado Livre
        </span>
        <p className="text-sm">Também procurar no Mercado Livre.</p>
      </div>
      <a
        href={match.url}
        target="_blank"
        rel={match.monetized ? "sponsored noopener noreferrer" : "nofollow noopener noreferrer"}
        className="chip min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold"
      >
        Ver no Mercado Livre
      </a>
    </div>
  );
}
