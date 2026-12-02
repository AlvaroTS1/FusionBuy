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
        <div>
          <p className="text-sm">Buscar no Mercado Livre <span className="muted">(abre a busca da loja, não é um produto encontrado aqui)</span>.</p>
          {/* O ML documenta preço por nível de comprador, cupons, Pix e frete por CEP:
              nenhum valor daqui é universal (docs/AUDITORIA_DIVERGENCIA_PRECOS_MERCADO_LIVRE.md). */}
          <p className="text-[11px] muted">
            Preço final e frete são confirmados no Mercado Livre e podem variar por conta, nível Meli+, região, cupom ou forma de pagamento.
          </p>
        </div>
      </div>
      <a
        href={match.url}
        target="_blank"
        rel={match.monetized ? "sponsored noopener noreferrer" : "nofollow noopener noreferrer"}
        className="chip min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold"
      >
        Buscar no Mercado Livre
      </a>
    </div>
  );
}
