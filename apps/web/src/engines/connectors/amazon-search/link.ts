/**
 * Amazon Associados — link de busca com a tag da Fusion Buy.
 *
 * Conta: `fusionbuybr-20` (identificação de rastreamento própria do Fusion
 * Buy). NUNCA a `atsautomacoes-20`, que é de outro negócio — misturar as duas
 * atribuiria vendas do Fusion Buy à conta errada (e vice-versa).
 *
 * Formato: link de texto padrão do programa (`/s?k=<busca>&tag=<id>`), que a
 * Amazon aceita em qualquer página do site com o parâmetro `tag`. Não usa
 * API, não raspa nada, não inventa preço/estoque.
 */
export const FUSION_BUY_AMAZON_TAG = "fusionbuybr-20";
const FORBIDDEN_TAGS = new Set(["atsautomacoes-20"]);

/** Tag efetiva: AMAZON_ASSOCIATE_TAG (se válida e não proibida) ou a padrão da Fusion Buy. */
export function amazonAssociateTag(): string {
  const env = process.env.AMAZON_ASSOCIATE_TAG?.trim();
  if (env && /^[a-z0-9-]+-2\d$/i.test(env) && !FORBIDDEN_TAGS.has(env.toLowerCase())) return env;
  return FUSION_BUY_AMAZON_TAG;
}

export function buildAmazonSearchUrl(query: string, tag: string = amazonAssociateTag()): string {
  const k = query.replace(/\s+/g, " ").trim();
  return `https://www.amazon.com.br/s?k=${encodeURIComponent(k)}&tag=${encodeURIComponent(tag)}`;
}
