# Expansão de fontes e afiliados: situação em 01/12/2026

Branch `feat/multi-source`. Nada desta branch foi publicado em produção.

## Resumo
| Plataforma | Situação | Integrado no código | Depende de você |
|---|---|---|---|
| Awin (lojas BR) | Ativa. 54 de 57 feeds sincronizados hoje, cerca de 795 mil produtos | Sim (em produção) | Novo `AWIN_OAUTH_TOKEN` (o atual dá 401) |
| Shopee Afiliados | Inscrição aceita em 07/07/2026 | **Conector pronto** (`shopee-affiliate`) | AppID e Secret da Open API do painel de afiliado; dados bancários e fiscais aprovados |
| Shopee Open Platform | API de vendedor, não serve para catálogo de terceiros | Removida da busca | Nada (não é o caminho) |
| Amazon Associados | `fusionbuybr-20`; faltam 3 vendas qualificadas (aviso de 21/10/2026, prazo de 90 dias) | **Links corrigidos para `fusionbuybr-20`** (antes usavam `atsautomacoes-20`) | Publicar a correção; acesso à API depende de vendas |
| AliExpress BR & LATAM (Awin) | Espaço aprovado em 29/07/2026, aguardando confirmação do AliExpress | Entra automaticamente pelo feed Awin quando ficar "Joined" | Confirmar no painel Awin; publicar o diagnóstico |
| KaBuM! | Programa pela Awin (cookie de 1 dia, segundo o perfil) | Entra automaticamente se aprovado | Candidatura na Awin |
| Magalu | Programa próprio ("Parceiro/Influenciador Magalu"), por links; sem API pública de catálogo encontrada | Não | Avaliar o programa |
| Carrefour, Casas Bahia | Nenhum programa válido confirmado. Casas Bahia não está entre os feeds aprovados hoje | Não | O diagnóstico da Awin mostra o status |
| Mercado Livre | API de busca responde 403 (app sem permissão) | Conector existente, sem resultado | Permissão no painel de desenvolvedor do ML, ou programa de afiliados por link |

## Shopee
- **Situação:** há dois produtos diferentes. O **programa de Afiliados** (catálogo e links rastreados) é o que serve ao Fusion Buy. A **Open Platform** (`SHOPEE_PARTNER_ID/KEY`, já na Vercel) é a API de vendedor, para gerenciar a própria loja. O conector antigo usava a Open Platform, nunca buscou nada e aparecia como "configurado".
- **Obtenção de produtos (permitida):** Affiliate Open API (GraphQL), consulta `productOfferV2(keyword, sortType, page, limit)`.
- **Links:** o campo `offerLink` de cada oferta já é o link de afiliado. Para sub-IDs por campanha existe a mutação `generateShortLink(originUrl, subIds)` (não usada ainda: seria uma chamada por produto).
- **Rastreamento:** pelo AppID do afiliado, no painel Shopee. A comissão só é paga com dados bancários e fiscais aprovados.
- **Requisitos pendentes:**
  1. No painel `affiliate.shopee.com.br`, seção **Open API**: gerar AppID e Secret.
  2. Criar na Vercel `SHOPEE_AFFILIATE_APP_ID` e `SHOPEE_AFFILIATE_SECRET` (Production).
  3. Concluir os dados bancários e fiscais.
- **Cuidado:** o endpoint BR (`open-api.affiliate.shopee.com.br/graphql`) e os campos de `productOfferV2` vêm de clientes e documentação de terceiros. A assinatura foi confirmada em código de referência. Ao ativar, o primeiro erro da API aparece no log `shopee-affiliate HTTP ...` e mostra se algum campo precisa de ajuste.
- **Custos e limitações:** gratuito. Os limites de requisição não estão documentados publicamente. Preço e estoque vêm em tempo real, a cada busca.
- **Testes:** `scripts/shopee-affiliate.test.ts`, 19 verificações (assinatura, escape da query, normalização, nenhuma chamada sem credencial, erro sem derrubar a busca).

## Amazon
- **Situação:** os 20 atalhos de busca do Fusion Buy eram links curtos `link.amazon` gerados na conta **`atsautomacoes-20`**. Vendas vindas do Fusion Buy estavam sendo atribuídas à conta errada e não contavam para as 3 vendas da `fusionbuybr-20`.
- **Corrigido na branch:** URLs `amazon.com.br/s?k=<busca>&tag=fusionbuybr-20`. Uma variável `AMAZON_ASSOCIATE_TAG` com `atsautomacoes-20` é recusada. O banner leva `rel="sponsored"`.
- **Obtenção de produtos:** só link de busca, sem preço nem estoque. A PA-API 5 foi descontinuada em 2026 e substituída pela **Creators API** (OAuth). Fontes de terceiros dizem que o acesso exige vendas recentes (fala-se em 10 em 30 dias). Confirmar no Associates Central.
- **Regra das 3 vendas:** contas novas precisam de 3 vendas qualificadas em 180 dias. Compras próprias ou de parentes não contam. Sem isso, a conta é encerrada.
- **Recomendação:** publicar a correção da tag o quanto antes. Cada clique de hoje vai para a outra conta.
- **Testes:** `scripts/amazon-search.test.ts`, 16 verificações mais 4 da tag.

## AliExpress BR & LATAM (Awin)
- **Situação (log de produção, 01/12 23h):** o anunciante "Aliexpress BR & LATAM" (id 18879) está **active** na Awin, com 20 feeds, mas com região "BU" em vez de "BR". Por isso o filtro de região deixou ele de fora. Antes de importar, é preciso ver o idioma e a moeda de cada um dos 20 feeds e trazer só os do Brasil.
- **Verificado no mesmo dia:** os 20 feeds são por categoria (Mobile Phones, Consumer Electronics, Home Appliances...), **todos em inglês**, cerca de 13,5 mil produtos ao todo. Nenhum é do Brasil. **Não importados:** buscas em português ("fone", "celular") não encontrariam títulos em inglês, e a moeda não está na lista de feeds. Alternativa sem importar: atalho de busca no AliExpress com deeplink da Awin, como o da Amazon.
- **Atalho publicado (01/12 23h30):** toda busca mostra, depois dos resultados, "Ver no AliExpress" com o selo Importado. O link é `awin1.com/cread.php?awinmid=18879&awinaffid=<publisher>&ued=<busca em pt.aliexpress.com>`. Testado em produção: a Awin responde 302 para `s.click.aliexpress.com` (rastreador de afiliados do AliExpress). Sem `AWIN_PUBLISHER_ID` o atalho não aparece.

## Token OAuth da Awin (verificado em 01/12 23h22)
Diagnóstico registrado no log da sincronização, sem o valor do token: a variável tem 36 caracteres, sem espaços, aspas ou prefixo "Bearer"; o publisherId é numérico. `GET /accounts` (que testa só o token) responde **401**, e `/publishers/{id}/programmes` também. Conclusão: **o token está inválido ou expirado**, não é erro de formato nem de publisher. Precisa ser gerado de novo no painel da Awin (Toolbox > API Credentials) e trocado na Vercel.
- Endpoints que dependem do token: `/programmes` (lojas aprovadas; hoje substituído pela coluna Membership Status da lista de feeds), `/linkbuilder/generate` e `/linkbuilder/quota` (deeplinks por produto). Os feeds de produtos e o atalho do AliExpress não usam o token e seguem funcionando.
- **Método permitido:** feed de produtos da Awin (o mesmo pipeline das outras lojas) e deeplinks da Awin. Quando o anunciante ficar "Joined", ele entra sozinho na sincronização, sem código novo.
- **Rastreamento:** link `aw_deep_link` com o ID de publisher. O perfil da Awin informa cookie de 100 dias.
- **Diagnóstico pronto na branch:** a sincronização passa a registrar no log o status de AliExpress, KaBuM!, Magalu, Carrefour, Casas Bahia e outras (aprovado, pendente ou não inscrito; região; nº de feeds). É só leitura. Precisa ser publicado para rodar, porque a chave do feed existe só em produção.
- **Atenção:** AliExpress é importado, então os produtos irão para o fim da lista com aviso de frete e impostos, como o eBay.

## Outras
- **KaBuM!:** programa pela Awin (o perfil diz cookie de 1 dia e taxa operacional de 25% da comissão). Cobre notebook, RTX e PS5, as categorias que hoje caem no eBay. **Prioridade de candidatura.**
- **Magalu:** programa próprio, por links. Sem API pública de catálogo encontrada. Daria só um atalho de busca, como o da Amazon.
- **Carrefour e Casas Bahia:** nenhum programa válido confirmado nesta pesquisa. A Casas Bahia já teve produtos via Awin (estão no banco desde agosto) e hoje não está entre os feeds aprovados. Desde a última publicação, seus produtos ficam fora da busca para não mostrar preço velho nem link que talvez não pague. Isso custou o topo das buscas "iPhone 15" e "capa para iPhone 15".

## Arquitetura entregue
- `source-info.ts`: cada fonte declara origem, região, atualização, se gera comissão e por qual programa. `status()` expõe isso. **Não entra no ranking.**
- Cada conector isolado (`runConnector` e `Promise.allSettled`): uma falha vira lista vazia, sem afetar as outras fontes.
- Normalização para o mesmo `Product` e deduplicação por loja + título. Importados vão por último, por custo real ao consumidor e não por comissão.

## O que precisa da sua autorização
1. **Publicar a branch em produção.** O principal motivo é a tag da Amazon; também liga o diagnóstico da Awin.
2. Gerar o AppID e o Secret da Shopee Afiliados e cadastrá-los na Vercel.
3. Novo token OAuth da Awin.
4. Candidaturas na Awin: KaBuM! e lojas de eletrônicos e informática. Conferir o AliExpress.

Fontes: [Amazon Creators API (deprecação da PA-API)](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/paapiv5-deprecation), [PA-API 5](https://webservices.amazon.com/paapi5/documentation/), [cliente Shopee Affiliate Open API](https://github.com/snja/shopee-affiliate-openapi), [Shopee: acesso à API](https://help.shopee.sg/10/article/191702-API-Access), [AliExpress na Awin](https://ui.awin.com/merchant-profile/18879), [KaBuM! afiliados](https://kabum.com.br/hotsite/afiliados/), [KaBuM! na Awin](https://ui.awin.com/merchant-profile/17729), [Parceiro Magalu](https://www.divulganinja.com.br/blog/parceiro-magalu-o-que-e-como-funciona-2026), [regra das 3 vendas](https://ecommercenapratica.com/blog/como-ser-afiliado-amazon/).
