/**
 * Discovery Panel V2 — DiscoveryState centralizado.
 * Um único objeto (nunca booleans espalhados) descreve tudo que o usuário
 * refinou na sessão de busca atual. O Discovery NUNCA monta texto de busca
 * livre a partir daqui — quem interpreta continua sendo o FSKE (cada entrada
 * da trilha já é um `RefinementOption` que o FSKE gerou, com o texto de busca
 * pronto em `.query`). Preço é a única exceção: não é vocabulário do FSKE, é
 * um filtro estrutural que já existia em `ProductQuery.priceMin/priceMax` —
 * aqui só decidimos QUAL faixa está ativa, nunca inventamos um novo campo.
 */
import type { RefinementOption } from "@/engines/fske";

export interface PriceBucket {
  id: string;
  label: string;
  priceMin: number | null;
  priceMax: number | null;
}

/** Faixas reais — mapeiam 1:1 pro ProductQuery.priceMin/priceMax que Feed Store/eBay/ML já respeitam. Nenhum filtro novo inventado no backend. */
export const PRICE_BUCKETS: PriceBucket[] = [
  { id: "500", label: "Até R$ 500", priceMin: null, priceMax: 500 },
  { id: "1000", label: "Até R$ 1.000", priceMin: null, priceMax: 1000 },
  { id: "2000", label: "Até R$ 2.000", priceMin: null, priceMax: 2000 },
  { id: "above2000", label: "Acima de R$ 2.000", priceMin: 2000, priceMax: null },
];

export interface DiscoveryState {
  /** A busca que o usuário realmente digitou/enviou, antes de qualquer clique no Discovery — usada por "Limpar filtros". */
  baseQuery: string;
  /** Trilha de refinamentos (marca -> família -> linha), em ordem. Cada item É um RefinementOption real que o FSKE devolveu — nunca texto inventado aqui. */
  trail: RefinementOption[];
  /** Faixa de preço ativa — grupo EXCLUSIVO (radio): no máximo uma. */
  priceBucket: PriceBucket | null;
}

export const EMPTY_DISCOVERY_STATE: DiscoveryState = { baseQuery: "", trail: [], priceBucket: null };

export function hasActiveFilters(state: DiscoveryState): boolean {
  return state.trail.length > 0 || state.priceBucket !== null;
}

/** O texto de busca "vigente" dado o estado atual: o último passo da trilha, ou a busca-base se a trilha estiver vazia. */
export function currentDiscoveryQuery(state: DiscoveryState): string {
  return state.trail.length > 0 ? state.trail[state.trail.length - 1].query : state.baseQuery;
}
