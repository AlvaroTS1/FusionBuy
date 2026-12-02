# Auditoria — divergência de preços e personalização no Mercado Livre

Data: 02/12/2026 · Branch: `feat/mercadolivre-afiliados` (sem deploy, sem merge, produção intocada)
Relacionados: [AUDITORIA_MERCADO_LIVRE.md](AUDITORIA_MERCADO_LIVRE.md) · [INTEGRACAO_AFILIADOS_MERCADO_LIVRE.md](INTEGRACAO_AFILIADOS_MERCADO_LIVRE.md)

## 0. Conclusão em uma frase

**O próprio Mercado Livre documenta que o preço de um anúncio depende do comprador** (nível de fidelidade, Meli+/Mercado Pontos, cupom, Pix, canal, região/frete). Nenhum endpoint devolve "o preço que *este* cliente vai pagar". Por isso, o Fusion Buy trata todo preço como **observação com procedência** e avisa quando ele pode mudar. Também não declara "mesmo produto mais barato" sem prova de identidade (GTIN ou produto de catálogo).

## 1. Documentação consultada

Todas as páginas são oficiais e foram lidas em 02/12/2026 pelo navegador. O site bloqueia leitores automáticos com 403, mas abre normalmente no navegador. A página de preços tinha "Última atualização em 14/10/2026".

| Tema | Página oficial |
|---|---|
| Preços (sale_price, prices) | https://developers.mercadolivre.com.br/pt_br/api-de-precos |
| Itens, buscas, multiget, /items/bulk | https://developers.mercadolivre.com.br/pt_br/itens-e-buscas |
| Buscador de produtos (/products/search, /products/{id}) | https://developers.mercadolivre.com.br/pt_br/buscador-de-produtos |
| User Products | https://developers.mercadolivre.com.br/pt_br/user-products |
| Preço por variação | https://developers.mercadolivre.com.br/pt_br/preco-variacao |
| Variações / SELLER_SKU | https://developers.mercadolivre.com.br/pt_br/variacoes |
| Identificadores (GTIN) | https://developers.mercadolivre.com.br/pt_br/identificadores-de-produtos |
| Kits virtuais | https://developers.mercadolivre.com.br/pt_br/kits-virtuais |
| Competição de catálogo (price_to_win) | https://developers.mercadolivre.com.br/pt_br/concorrencia-em-catalogo |
| Central de promoções (tipos, top_deal_price) | https://developers.mercadolivre.com.br/pt_br/gerenciar-ofertas |
| Cupons do vendedor | https://developers.mercadolivre.com.br/pt_br/cupons-do-vendedor |
| Campanha co-participação Pix | https://developers.mercadolivre.com.br/pt_br/campanha-co-participacao-para-pix |
| Custos de envio | https://developers.mercadolivre.com.br/pt_br/custos-de-envio |
| FAQ Promoções/Precificação | https://developers.mercadolivre.com.br/pt_br/promocoes-precificacao |
| FAQ Mercado Envios — custos | https://developers.mercadolivre.com.br/pt_br/mercado-envios-custos-e-cotacoes |
| FAQ Rate limit / 429 | https://developers.mercadolivre.com.br/pt_br/rate-limit-erro-429 |

Também existem, no índice oficial, páginas que **não detalhei**: "Preços por quantidade B2C/B2B", "Referências de preços", "Automatizações de preços" e "Frete dinâmico". Elas confirmam que há preço por quantidade e frete dinâmico, mas os campos não foram auditados aqui.

## 2. Endpoints e o que cada um entrega de preço

Todos exigem `Authorization: Bearer` (ver §5.1).

| Endpoint | Preço que retorna | O que **não** informa |
|---|---|---|
| `GET /items/{id}/sale_price?context=channel_marketplace[,buyer_loyalty_N]` | `amount` (preço de venda **vencedor** para o canal e o **nível de comprador** pedidos), `regular_amount` (preço "de"), `metadata.promotion_id` / `promotion_type`, `reference_date` | cupom, desconto Pix, parcelamento, frete por CEP, preço para *um* comprador específico (só por nível 3–6). Doc: o preço riscado "não será necessariamente o mesmo que o regular_amount de /prices" |
| `GET /items/{id}/prices` | lista de preços `standard` e `promotion` com `conditions.context_restrictions` (canal e/ou `buyer_loyalty_*`), `start_time`/`end_time`, `last_updated` | qual deles vence para um comprador (isso é o sale_price); dados confidenciais ficam ocultos se o token não for do vendedor |
| `GET /items/{id}` e multiget `GET /items?ids=` (máx. 20) / `GET /items/bulk?ids=` ("Novo"; `status_code`, `attributes=body.x`) | `price`, `base_price`, `original_price` — **em descontinuação**: a doc manda usar `/prices` | personalização; `available_quantity` em recursos públicos é **faixa** (RANGO_1_50 → 1, RANGO_51_100 → 50 … RANGO_501_5000 → 500), não o estoque real |
| `GET /products/search?site_id=MLB&status=active&q=` ou `&product_identifier=<GTIN>` | **não retorna preço**: retorna produtos de catálogo (id, domain_id, name, attributes com BRAND/MODEL/GTIN…) | preço, vendedor, estoque |
| `GET /products/{id}` | `buy_box_winner` (item_id, seller_id, `price`, shipping, condition…), `buy_box_winner_price_range`, `pickers`, `children_ids`/`parent_id` | por que aquele vendedor venceu agora (o front pode recalcular por geolocalização, Full/SameDay e horário — FAQ) |
| `GET /items/{id}/price_to_win?version=v2` | `current_price`, `price_to_win`, `boosts` (frete grátis, parcelas sem juros…) | é ferramenta do **vendedor** dono do item |
| `GET /seller-promotions/...` | tipos DEAL, MARKETPLACE_CAMPAIGN, PRICE_DISCOUNT, LIGHTNING, DOD, VOLUME, PRE_NEGOTIATED, SMART, PRICE_MATCHING, UNHEALTHY_STOCK, SELLER_CAMPAIGN, SELLER_COUPON_CAMPAIGN, BANK (Pix); `top_deal_price` | é API do vendedor (token do vendedor) |
| User Products: `/user-products/{id}`, `/sites/MLB/user-products-families/{family_id}` | — | o mesmo UP pode estar em **vários itens com preços diferentes** ("um iPhone vermelho pode estar no item1 em 3 parcelas e no item2 com outro preço") |

## 3. Identidade do produto: o que a documentação oferece

- **GTIN** (EAN-13, UPC-12, ITF-14) é o identificador global. É obrigatório só em categorias com a tag `required`, e o vendedor pode justificar a ausência com `EMPTY_GTIN_REASON`. Logo, **muitos anúncios não têm GTIN**.
- **Produto de catálogo** (`catalog_product_id`, `/products/{id}`): página única criada pelo ML com ficha técnica "suficientemente específica". Produtos *pais* nunca estão `active`; a compra é sempre no filho (variante).
- **User Product / família**: o UP descreve o produto "no nível de variação". A família agrupa UPs que compartilham `PARENT_PK` e variam em `CHILD_PK` (cor, tamanho…). **Mesma família ≠ mesmo produto.**
- **SKU**: `SELLER_SKU` é do vendedor e não identifica o produto entre lojas.
- **Kits virtuais**: um item kit tem componentes e quantidades próprios e imutáveis. **Kit ≠ unidade.**
- **Condição**: `condition` (new/used) no item e no buy_box_winner.

## 4. Divergência de preços: fatos, relatos e hipóteses

### 4.1 Fatos documentados pelo Mercado Livre
1. **Preço por nível de comprador:** o `context` do sale_price aceita `buyer_loyalty_3` a `buyer_loyalty_6` ("não disponível em MLU e MPE"; o MLB não está excluído). Preços em `/prices` podem ter `context_restrictions` de loyalty.
2. **Preço exclusivo para compradores destaque:** `top_deal_price` é o "Preço exclusivo disponível apenas para compradores destaque (níveis 3 a 6 do Mercado Pontos)".
3. **Cupons:** o cupom do vendedor é "acumulativo com a promoção ativa (apenas um cupom por venda)" e é aplicado sobre o total. Com `partial_coupon_code`, "apenas compradores com esse código poderão usá-lo". Tem `redeems_per_user`, `min_purchase_amount` e `budget`.
4. **Pix:** "descontos aplicados aos pagamentos com PIX" são uma campanha co-financiada (tipo `BANK`, `payment_method: PIX`). O preço muda conforme a forma de pagamento.
5. **Canal:** preços diferentes por canal (`channel_marketplace`, `channel_mshops`, `channel_proximity`, `mp_*`).
6. **Variação:** com Preço por Variação/User Products, cada variante (e cada item do mesmo UP) pode ter preço, parcelamento e promoção próprios.
7. **API × site:** "O frontend pode aplicar decorações em tempo real ou recálculos de apresentação… por isso podem existir discrepâncias". O front também "pode aplicar recálculos por geolocalização, disponibilidade Full/SameDay ou janelas horárias que alteram o vendedor destacado".
8. **Frete:** depende de CEP, logística e preço (`mandatory_free_shipping` acima de um limite). O custo final real é o de `/shipments/{id}/costs`, ou seja, só depois do pedido.
9. **Promoções com janela:** `start_time`/`end_time`. Uma promoção programada "não será refletida" até a data.

### 4.2 Relatos de consumidores (não verificados)
- O mesmo anúncio ~25% mais caro numa conta Meli+ do que sem login: [Reclame Aqui](https://www.reclameaqui.com.br/mercado-livre/precos-diferentes-no-mercado-livre-para-o-mesmo-produto-com-e-sem-meli_KHl_l-RsKTh3rsT3/).
- Valores mais altos para assinante Meli+; segundo o relato, a empresa respondeu que as ofertas são personalizadas por conta: [Reclame Aqui](https://www.reclameaqui.com.br/mercado-livre/produto-com-valores-mais-altos-para-quem-e-assinante-meli_Ravr6tBjerIGdmQc/).
- R$ 427 deslogado × R$ 503 logado (atribuído pelo consumidor ao frete embutido): [Reclame Aqui](https://www.reclameaqui.com.br/mercado-livre/mercado-livre-disparidade-de-precos-no-frete-gratis-e-beneficios-meli-induzem-ao-erro_-GMd2VA4yOPrg7RU/).
- Diferenças de até R$ 200 ao logar. Segundo resposta da empresa citada no relato, algoritmos personalizam preços e ofertas por promoções exclusivas, região, histórico, cupons e meios de pagamento: [Reclame Aqui](https://www.reclameaqui.com.br/mercado-livre/precos-mais-caros-ao-logar-na-conta-do-mercado-livre_mGXsyTJW1rqq2SLp/).
- Argentina: a polêmica sobre "precios dinámicos" foi negada pela empresa, que descreveu testes aleatórios e temporários por grupos: [Diario de Cuyo](https://www.diariodecuyo.com.ar/argentina/precios-dinamicos-la-polemica-usuarios-mercado-libre-montos-distintos-un-mismo-producto-n6567882). Isso não se aplica automaticamente ao Brasil.

### 4.3 Hipóteses **não comprovadas**
- Preço diferente por **histórico individual de compras**: aparece só em resposta da empresa citada por consumidor; não há endpoint nem doc técnica.
- Preço diferente por **dispositivo** (app × web): não encontrei documentação. Os relatos misturam isso com cupons do app.
- **Testes A/B de preço** no Brasil: só há a declaração sobre a Argentina.
- Meli+ pagar **mais**: os relatos existem, mas a explicação técnica mais provável (frete, vendedor destacado por região, cupom) não foi isolada.

## 5. Testes

### 5.1 Executados daqui (sem login, só leitura pública), 02/12/2026

| Chamada sem token | Resultado |
|---|---|
| `/sites/MLB` | 200 |
| `/sites/MLB/search?q=` | 403 `forbidden` |
| `/items/{id}`, `/items/bulk?ids=`, `/items/{id}/prices`, `/items/{id}/sale_price` | 403 `PA_UNAUTHORIZED_RESULT_FROM_POLICIES` |
| `/items?ids=` | 401 (nginx) |
| `/products/search`, `/products/{id}/items` | 403 PolicyAgent |
| `/products/{id}` | 401 `authorization value not present` |

**Nenhum dado de preço é obtido sem token.** Não usei o token da aplicação: renovar o refresh token **rotaciona** o que está em produção (risco de quebrar o que está no ar), e o uso da API no comparador segue vetado até autorização do ML (cl. 2 e 5.2). Não comparei preços reais por isso.

### 5.2 Matriz de testes (para execução autorizada)

Escolha 3 anúncios: um com GTIN em catálogo, um com promoção ativa e um de vendedor com cupom. Para cada anúncio, registre data/hora, item_id, user_product_id, catalog_product_id, preço exibido, preço "de", frete, parcelas, vendedor destacado e a captura de tela.

| # | Condição | Meio oficial para identificar | Só confirmável na página pelo comprador? |
|---|---|---|---|
| 1 | Visitante × logado (mesmo navegador/CEP) | `sale_price?context=channel_marketplace` (sem loyalty) = referência de visitante | Sim: o preço logado é do comprador |
| 2 | Nível de fidelidade 3/4/5/6 | `sale_price?context=channel_marketplace,buyer_loyalty_N` para cada N e `/prices` (context_restrictions) | O nível real da conta, só o comprador vê |
| 3 | Meli+ × sem Meli+ | Como #2 (a doc fala em níveis do Mercado Pontos; a relação Meli+ ↔ nível não está documentada) | Sim |
| 4 | CEP A × CEP B (capital × interior) | Custo de envio por item/CEP na doc de envios; `buy_box_winner` pode mudar (FAQ) | Sim: frete e vendedor destacado no front |
| 5 | Pix × cartão × parcelado | Campanha `BANK`/PIX existe (API do vendedor); `boosts.free_installments` em price_to_win (vendedor) | Sim: o desconto só aparece no checkout |
| 6 | Cupom do vendedor / do ML | `SELLER_COUPON_CAMPAIGN` (API do vendedor); cupom com código só para quem o tem | Sim |
| 7 | Promoção agendada/expirando | `/prices` → `start_time`/`end_time`; `sale_price.metadata.promotion_id` | Não: a API informa |
| 8 | Canal (ML × Mercado Shops) | `/prices` context_restrictions | Não |
| 9 | App × web | Nenhum meio oficial | Sim (hipótese não documentada) |
| 10 | Mesma família, variante diferente (cor/GB) | `/user-products/{id}` → family; itens por UP | Não: a API informa |
| 11 | Kit × unidade | Item kit (componentes e quantidades) | Não |

**Critério:** só concluir "preço igual" se `item_id`, variante (UP) e contexto forem os mesmos. Só concluir "preço diferente por personalização" se a diferença persistir com o mesmo CEP, a mesma forma de pagamento, sem cupom e no mesmo minuto.

## 6. Riscos de comparação incorreta

1. Usar `price` de `/items` (em descontinuação) como preço atual.
2. Apresentar como universal um preço restrito a `buyer_loyalty_*` ou o `top_deal_price`.
3. Comparar o preço de uma variante (128 GB, preta) com outra (256 GB, azul) da mesma família.
4. Comparar kit com unidade, usado com novo, 127 V com 220 V, ou acessório com aparelho.
5. Tratar título parecido como mesmo produto quando não há GTIN.
6. Mostrar promoção já vencida ou ainda agendada.
7. Somar ou omitir frete: a API não dá o frete do cliente antes do pedido.
8. Exibir preço antigo sem dizer quando foi consultado.

## 7. Regras implementadas no Fusion Buy

| Regra pedida | Implementação | Arquivo |
|---|---|---|
| Identificação rigorosa | GTIN com dígito verificador (8/12/13/14 → 14); marca; tokens de modelo; condição; unidades/kit; acessório; voltagem; cor; tamanho; capacidade/volume/peso/potência/tela/bateria. **"Mesmo produto" só com GTIN ou produto de catálogo iguais e sem nenhum conflito.** Sem prova → "não confirmado" | `src/engines/price-integrity/identity.ts` |
| Fonte e horário | `Offer.priceQuote` (opcional): `source`, `observedAt` (null quando desconhecido, nunca inventado) | `price-integrity/types.ts`, `product-index/types.ts` |
| Preço retornado e promoção | `amountBRL`, `regularAmountBRL`, `promotion {id,type,startsAt,endsAt}`; parser do `sale_price` e do `/prices` documentados | `price-integrity/mercadolivre-prices.ts` |
| Preço sujeito a condições | `knownConditions` (comprovadas nos dados) × `possibleVariations` (documentadas, mas não resolvidas por comprador); `buyerDependent` quando há preço restrito a nível; `top_deal_price` sempre condicional | idem |
| Anunciado × final | `finalPriceConfirmedAtStore: true` e `shippingIncluded: false` em toda cotação | `types.ts` |
| Limites do ML / desatualização | `assessFreshness`: fresh/stale/promotion_expired/promotion_not_started/unknown. Teto de 1 h para ML (**escolha nossa**: o ML não publica TTL; recomenda o tópico `items_prices` + backoff no 429) | `price-integrity/index.ts` |
| Prevenção de comparação falsa | `assessComparison` → `allowed` só com mesmo produto comprovado, sem preço condicional nem velho. Na tela de comparação aparece a faixa "Mesmo produto confirmado", "não são o mesmo produto — voltagem: 220 × 127" ou "não confirmamos que sejam o mesmo produto" | `index.ts`, `src/lib/price-notice.ts`, `CompareModal.tsx` |
| Aviso de login/cupom/região/condição | Cartão do produto: "Preço pode mudar na loja (nível de comprador/Meli+, conta logada, cupom, forma de pagamento, região/CEP). Preço final e frete confirmados no site da loja." Aparece em toda oferta do ML. Ofertas de outras lojas só recebem aviso se houver condição/atraso comprovado (nada inventado) | `ProductCard.tsx`, `price-notice.ts` |
| Experiência do cliente | Atalho do ML: "Preço final e frete são confirmados no Mercado Livre e podem variar por conta, nível Meli+, região, cupom ou forma de pagamento." | `MercadoLivreSearchBanner.tsx` |
| Idiomas | Textos nos 6 idiomas (pt, en, es, fr, it, de) | `src/i18n/*` |

**Não implementado de propósito:** nenhuma chamada à API de preços do ML (vetada no comparador sem autorização) e nenhum "preço personalizado" calculado ou estimado.

### Testes automatizados
`scripts/price-integrity.test.ts`: **70/0**. Cobre GTIN, todos os conflitos de identidade (kit, unidades, voltagem, GB/TB, cor, usado/recondicionado, acessório, modelo, marca, mesmo GTIN com condição diferente), sale_price com e sem `buyer_loyalty`, moeda ≠ BRL, `/prices` (vencido, agendado, outro canal, restrito por nível), `top_deal_price`, frescor, avisos e a trava de comparação, com os textos nos 6 idiomas.

Regressão: link-engine 58, mercadolivre-affiliate 25, awin 66, feed-engine 70, feed-memory 21, search-acceptance 50, decision 34, hub 42, connectors 21, i18n-search 22, shopee 19, purchase-link 17, aliexpress 8, amazon ok, result-diversity 4 e recovery 14, todos sem falha. `tsc` e `next build` OK.

**Verificação visual não feita:** o servidor de desenvolvimento local não hidrata, porque a CSP do projeto bloqueia `eval` no modo dev (problema anterior a esta mudança) e não há banco/chaves locais para gerar resultados. A cobertura é por testes e build.

## 8. Depende de autorização

1. **Autorização expressa do ML** para usar a API num comparador (`MELI_API_COMPARATOR_AUTHORIZED=true`). Só então: consultar `sale_price` (sem loyalty) como preço anunciado; `/prices` para promoções e preços restritos; `/products/search?product_identifier=` para casar por GTIN; assinar `items_prices` para manter o preço fresco. O parser já está pronto e testado.
2. **Execução da matriz §5.2** por você, com sua conta e sem acessar contas de terceiros. Com a autorização, eu rodo a parte da API.
3. **Token:** quando autorizado, persistir o refresh token rotacionado num cofre/banco e não em variável de ambiente (pendência da auditoria anterior).
4. **Feeds Awin:** hoje não preenchem `priceQuote.observedAt`. O dado existe (`FeedMerchant.lastSyncAt`), mas ligá-lo mexe no motor de feed em produção, então fica para uma etapa aprovada.
