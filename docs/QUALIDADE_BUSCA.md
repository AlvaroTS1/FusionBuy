# Qualidade de Busca — Fusion Buy

Data: 02/12/2026 · Branch: `feat/qualidade-busca` (**não publicada**, sem merge em `master`, sem deploy)

Meta: o 1º resultado precisa ser o **produto certo**, de uma **oferta brasileira confiável** e, de preferência, **comissionável**. A relevância vem antes da comissão.

## 1. Diagnóstico (código + produção)

Medido em 02/12 com 34 buscas reais na produção. São as 17 da auditoria anterior mais iPhone, notebooks, GPUs, smartwatches, air fryers, cadeira gamer, variantes e sinônimos. A fixture está em `apps/web/scripts/search-quality/fixtures/baseline-20261202.json`.

| # | Problema | Causa no código |
|---|---|---|
| 1 | eBay EUA no topo de 13 das 34 buscas (PS5, iPhone, RTX, Apple Watch, smartwatch…). Essas ofertas não pagam comissão e mostram preço em dólar convertido, sem frete nem imposto. | O eBay era um conector ativo para todos. O `demoteImports` só jogava o eBay para o fim quando havia oferta brasileira; sem ela, o eBay ficava em 1º. |
| 2 | Produto errado vencia o certo pelo preço (capa × iPhone; RTX 4070 para "RTX 4060"; "Revolution 8" para "Revolution 7"). | `rank()` pesa preço 45%, nota 35% e popularidade 20%. A única noção de relevância era contar os termos da busca presentes no título. Não havia identidade de modelo, variante ou público. |
| 3 | O peso comercial (loja oficial) podia passar um produto pior na frente. | `applyCommercialPreference` trocava vizinhos sem olhar a relevância. |
| 4 | O mesmo produto aparecia várias vezes. Por GTIN: fone bluetooth 17×, notebook gamer 19×, liquidificador 10×, air fryer 7×. | A deduplicação usava só loja + título; anúncios com o mesmo GTIN e títulos diferentes passavam. |
| 5 | O orçamento virava termo de busca: "até R$ 3.000" gerava a palavra "000" (busca vazia), e "até R$ 500" casava com "Tênis Ollie **500**". | As palavras-chave da intenção incluíam os números do orçamento. |
| 6 | "air fryer Mondial 127V" voltava **vazio**: as 21 Mondial 127V foram descartadas. | O filtro de intenção só aceitava "air fryer" no título. A Mondial anuncia como "Fritadeira Elétrica Sem Óleo". |
| 7 | "fritadeira sem óleo" trazia 5 produtos; "air fryer" trazia 132. | Não havia equivalência de termos no SQL nem nos tokens. |
| 8 | O preço em dólar convertido aparecia como se fosse preço final no Brasil. | Não havia aviso por oferta. |
| 9 | Quando não havia oferta certa, os atalhos oficiais (ML/AliExpress) ficavam **abaixo** de uma lista errada. | Posição fixa na interface. |

## 2. Correções (commits pequenos e separados)

1. **eBay fora da busca padrão do Brasil (reativável)** — `registry.ts`, `source-info.ts`.
   - Conector, credenciais e código do eBay ficam intactos.
   - Para religar: `SEARCH_INTERNATIONAL_SOURCES=ebay`, ou a modalidade `international` de `registry.active("international")`.
   - Uma fonte internacional só entra na busca BR se tiver **comissão rastreada** (é o caso do AliExpress, quando tiver conta aprovada).
2. **Motor de relevância** — `src/lib/relevance-ranking.ts` e `src/lib/search-ordering.ts`.
   - Classifica cada produto em faixas de relevância: 4 exato · 3 forte · 2 parcial · 1 fraco · 0 errado.
   - Considera:
     - marca e modelo;
     - GTIN/EAN;
     - número de geração ("Revolution 7" × "8", "iPhone 15" × "13");
     - qualificadores de linha (Pro/Max/Ultra/Plus/FE/Ti/XT);
     - tamanho, cor, capacidade e voltagem (bivolt aceita);
     - medidas (50" ≡ 50 polegadas);
     - público (masculino × feminino × infantil);
     - acessório × produto;
     - kit/combo;
     - usado/recondicionado.
   - A ordem final é: **faixa → cobertura dos termos → classe comercial → ordem anterior** (preço, nota, popularidade).
     - A classe comercial só **desempata dentro da faixa**: Brasil, comissão, preço nativo em BRL, estoque, frete grátis conhecido e preço sem condição.
     - Por isso a prioridade é Mercado Livre/Amazon/Awin → AliExpress, nunca acima da relevância.
   - O peso de loja oficial nunca troca produtos de faixas diferentes.
   - Produto da faixa 0 (errado) **sai da lista** e vai para `qualityDiscarded` com o motivo `relevance_conflict`. Nenhum produto é inventado para preencher.
   - Com ordenação por preço ou nota, a escolha do cliente é respeitada, mas produto errado não aparece.
3. **Orçamento não é palavra-chave** — `dropBudgetKeywords` no `discovery-service`.
4. **Duplicados por GTIN/variante** — `result-diversity.ts`:
   - mesmo GTIN na mesma loja: uma posição só;
   - mesmo GTIN em lojas diferentes: **um produto com várias ofertas** (vira comparação de preço);
   - GTIN diferente (outra cor ou capacidade) ou produto sem GTIN: **nunca** são agrupados.
   - A diversidade por loja agora age dentro de cada faixa.
5. **Preço estrangeiro convertido** — aviso `price.convertedForeign` nos 6 idiomas: "Preço convertido de moeda estrangeira, sem frete, impostos de importação e IOF — não é o preço final no Brasil."
   - Esse preço também perde pontos na classe comercial.
   - Os avisos já existentes continuam: preço anunciado × condicional (cupom, nível, login, pagamento) e "preço final na loja".
6. **Atalhos primeiro** — a API devolve `shortcutsFirst`.
   - Ele é verdadeiro quando não há resultado ou quando o 1º resultado não é pelo menos "forte".
   - Nesse caso, a interface mostra Mercado Livre → Amazon → AliExpress **antes** da lista.
7. **Sinônimos sem perder especificidade:**
   - "fritadeira (elétrica) sem óleo" ≡ "air fryer" ≡ "airfryer";
   - "relógio inteligente" ≡ "smart watch" ≡ "smartwatch".
   - A equivalência vale nos tokens (consulta e título) e no SQL (`retrievalEquivalents`, só amplia a busca).
   - O filtro de intenção aceita "fritadeira sem óleo/elétrica" como air fryer.
   - Marca, litros e voltagem continuam exigidos pela relevância.
   - Nada no sincronizador da Awin foi tocado; a mudança é só na consulta do `feed/store.ts`.

## 3. Antes × depois (34 buscas)

"Antes" é a resposta real da produção. "Depois" é o pipeline novo sobre **os mesmos candidatos**: `npx tsx scripts/search-quality/eval.ts <fixture> [--rerank]`.

| Métrica | Antes | Depois |
|---|---|---|
| 1º resultado = produto certo (qualquer origem) | 28 / 34 | 16 / 34 |
| **1º resultado certo E brasileiro** | 16 / 34 | **16 / 34** (nenhuma regressão) |
| % brasileiros no top 10 | 58% | **100%** |
| % com comissão no top 10 | 58% | **100%** |
| Duplicados no top 10 | 2 | **0** |
| Buscas sem produto (vão para os atalhos oficiais) | 3 | 16 |
| Latência p50 / máx. (API) | 2,8 s / 7,4 s | igual + reordenação local ≤ 34 ms |

Leitura honesta:
- Os 12 "acertos" que somem eram **ofertas do eBay EUA**: sem comissão, preço convertido, frete e importação desconhecidos.
  - O catálogo brasileiro atual (Awin) **não tem** iPhone, PS5, RTX/RX, Apple Watch, smartwatch avulso nem JBL Tune 520BT.
  - Nesses casos o Fusion Buy agora mostra **primeiro** os atalhos do Mercado Livre (com afiliado), da Amazon e do AliExpress, em vez de um produto importado ou errado.
  - Isso é cobertura de catálogo, não ranking. Ver §5.
- Erros que continuam, por falta de oferta BR exata:
  - **Galaxy Watch** — só há combos celular+relógio, que ficam em faixa 2 e acionam os atalhos primeiro;
  - **Revolution 7 masculino** — os Revolution 8 e Revolution 7 infantil foram removidos por conflito; sobram só resultados fracos, também com atalhos primeiro.
- Ganhos em buscas que antes estavam erradas:
  - "air fryer Mondial 127V" deve deixar de ser vazia. Na produção, as 21 Mondial 127V recuperadas eram descartadas pelo filtro que o sinônimo corrige; isso só se confirma depois do deploy;
  - orçamento não vira mais termo de busca;
  - TV 50": combos 65"+50" saem;
  - tênis masculino × feminino/infantil passa a ser separado.
- O efeito da recuperação (sinônimos no SQL e orçamento fora das palavras-chave) só pode ser medido de verdade **depois do deploy**, recapturando a fixture com `capture-fixtures.py`. A reordenação acima não cria candidatos novos.

## 4. Testes

`scripts/search-ranking-quality.test.ts` (novo, 44 verificações) cobre:
- as regras do motor;
- comissão nunca atravessando relevância;
- GTIN/variante;
- preço convertido;
- orçamento;
- sinônimos;
- a bateria de 34 buscas com limites mínimos:
  - 100% BR e 100% comissionável no top 10;
  - 0 duplicado;
  - 1º certo-e-BR nunca abaixo do baseline;
  - no máximo 2 buscas com resultado e 1º errado;
  - reordenação abaixo de 200 ms.

As suítes existentes estão na tabela abaixo.

`npx tsc --noEmit` OK · `next lint` (arquivos alterados) sem avisos · `next build` OK.

| Suíte | Resultado |
|---|---|
| search-ranking-quality (nova) | 44 / 0 |
| search-market | 11 / 0 |
| search-acceptance | 50 / 0 |
| search-quality · search-quality-regression | 37 / 0 · 108 / 0 |
| metamorphic · role-matrix · object-matrix | 10 / 0 · 11 / 0 · 11 / 0 |
| result-diversity · commercial-preference · recovery-week1 | 4 / 0 · 15 / 0 · 14 / 0 |
| awin · feed-engine · feed-memory · awin-auth-diagnostic | 66 / 0 · 70 / 0 · 21 / 0 · 9 / 0 |
| mercadolivre-affiliate · amazon-search · aliexpress-search · link-engine | 34 / 0 · 16 / 0 · 8 / 0 · 58 / 0 |
| price-integrity · purchase-link-service · ebay-compliance · currency | 70 / 0 · 17 / 0 · 31 / 0 · 15 / 0 |
| hub · connectors · decision · i18n-search · intent-clarification | 42 / 0 · 21 / 0 · 34 / 0 · 22 / 0 · 60 / 0 |
| text-match-adversarial · product-knowledge · shopping-intelligence | 1405 / 0 · 56 / 0 · 40 / 0 |
| query | 32 / 1. Falha **já existente** antes desta branch (verificado no commit `2844b17`, sem estas mudanças): "tokens não contêm ruído (reais/ate/500)". O orçamento é tratado agora no `dropBudgetKeywords`; o teste antigo do tokenizador não foi alterado. |

Durante o trabalho, 4 suítes acusaram regressões que **foram corrigidas antes do commit**:
- marca inferida do modelo ("iPhone" → Apple) exigida de capa, película e manual de terceiros;
- "gaming mouse" tratado como acessório;
- "RTX-4060" com hífen.

## 5. O que depende de você

- **Deploy:** não feito. Precisa da sua autorização.
- **Cobertura de catálogo BR** (o maior fator restante): iPhone, consoles, GPUs e smartwatches não existem hoje nas lojas Awin aprovadas. Opções:
  - aprovar anunciantes Awin desses segmentos;
  - conta AliExpress Portals aprovada (o conector já entra na busca BR quando tiver comissão);
  - Amazon PA-API (`fusionbuybr-20`) com acesso à API.
- **eBay internacional:** para reativar como modalidade internacional, basta `SEARCH_INTERNATIONAL_SOURCES=ebay`. Hoje ele está fora do padrão BR.
