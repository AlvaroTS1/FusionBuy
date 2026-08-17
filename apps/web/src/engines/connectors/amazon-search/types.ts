/**
 * Amazon Search Provider — catálogo de atalhos de busca oficiais.
 * Cada entrada representa um link de busca da Amazon (afiliado real, tag do
 * usuário), NUNCA um produto: sem preço, imagem, avaliação ou estoque, porque
 * esses dados não existem numa página de busca. Ver AmazonSearchProvider.
 */
export interface AmazonSearchEntry {
  keyword: string;
  affiliateUrl: string;
  enabled: boolean;
}

export interface AmazonSearchMatch {
  keyword: string;
  affiliateUrl: string;
}
