import type { AmazonSearchEntry } from "./types";

/**
 * Links reais de busca da Amazon (afiliado atsautomacoes-20), validados um a
 * um antes desta integração: nenhum é página de produto (/dp/{ASIN}) — todos
 * redirecionam para resultados de busca (/s?k=...). O código no fim da URL
 * curta (ex.: B0dynT6O9) é só o id do encurtador, não um ASIN real.
 * `keyword` é a query real extraída de cada redirecionamento (parâmetro k=).
 */
export const AMAZON_SEARCH_CATALOG: AmazonSearchEntry[] = [
  { keyword: "iphone 17 pro max", affiliateUrl: "https://link.amazon/B0dynT6O9", enabled: true },
  { keyword: "motorola edge 70", affiliateUrl: "https://link.amazon/B0c7TzYep", enabled: true },
  { keyword: "motorola edge 70 fusion", affiliateUrl: "https://link.amazon/B0bMzYQ8W", enabled: true },
  { keyword: "samsung s26", affiliateUrl: "https://link.amazon/B0fvTMcU4", enabled: true },
  { keyword: "tv 55 polegadas", affiliateUrl: "https://link.amazon/B066KWr1r", enabled: true },
  { keyword: "tv 50 polegadas", affiliateUrl: "https://link.amazon/B00eSg0ro", enabled: true },
  { keyword: "cadeira gamer", affiliateUrl: "https://link.amazon/B0eZ0RtKz", enabled: true },
  { keyword: "philips", affiliateUrl: "https://link.amazon/B05BzIdCo", enabled: true },
  { keyword: "brastemp", affiliateUrl: "https://link.amazon/B021X5WrK", enabled: true },
  { keyword: "new balance", affiliateUrl: "https://link.amazon/B030J10bA", enabled: true },
  { keyword: "fila", affiliateUrl: "https://link.amazon/B003UcPpT", enabled: true },
  { keyword: "vans", affiliateUrl: "https://link.amazon/B0cFTqJ4L", enabled: true },
  { keyword: "ray ban", affiliateUrl: "https://link.amazon/B0iQi2wea", enabled: true },
  { keyword: "óculos", affiliateUrl: "https://link.amazon/B0fRaCW41", enabled: true },
  { keyword: "brinquedos", affiliateUrl: "https://link.amazon/B08uJjW0K", enabled: true },
  { keyword: "casa", affiliateUrl: "https://link.amazon/B0hFNpdqT", enabled: true },
  { keyword: "ferramentas", affiliateUrl: "https://link.amazon/B04FyjiUF", enabled: true },
  { keyword: "shopping", affiliateUrl: "https://link.amazon/B04scg3fL", enabled: true },
  { keyword: "carro", affiliateUrl: "https://link.amazon/B0egWM41M", enabled: true },
  { keyword: "cabelo", affiliateUrl: "https://link.amazon/B09bYiaG8", enabled: true },
];
