import type { AliExpressSearchMatch } from "@/engines/connectors/aliexpress-search";

/**
 * Atalho para a busca do AliExpress (deeplink Awin). Nunca um ProductCard:
 * sem preço, imagem ou estoque. Discreto e com o aviso de importação, porque
 * o preço lá não inclui frete nem impostos.
 */
export function AliExpressSearchBanner({ match }: { match: AliExpressSearchMatch }) {
  return (
    <div className="surface mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 animate-rise-in">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/12 px-2 py-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400">
          🌏 Importado
        </span>
        <p className="text-sm">
          Buscar no AliExpress <span className="muted">(abre a busca da loja, não é um produto encontrado aqui). Preço sem frete e impostos de importação.</span>
        </p>
      </div>
      <a
        href={match.affiliateUrl}
        target="_blank"
        rel="sponsored noopener noreferrer"
        className="chip min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold"
      >
        Buscar no AliExpress
      </a>
    </div>
  );
}
